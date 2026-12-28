package bridge;

import static java.nio.charset.StandardCharsets.UTF_8;

import java.io.*;
import java.net.*;
import java.security.*;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;
import java.util.concurrent.ArrayBlockingQueue;
import javax.net.ssl.*;
import org.json.JSONObject;

/** A connection has one reader and one bounded writer. Binary bodies never pass through JSON. */
final class Wire implements Closeable {
  static final int PORT = 42831, PROTOCOL = 1, MAX_BODY = 384 * 1024;
  static final SecureRandom RANDOM = new SecureRandom();
  final SSLSocket socket;
  private final DataInputStream in;
  private final DataOutputStream out;
  private final ArrayBlockingQueue<Frame> queue = new ArrayBlockingQueue<>(40);
  private final Thread writer;
  volatile long writingSince;

  static JSONObject json(Object... kv) {
    try {
      JSONObject j = new JSONObject();
      for (int i = 0; i < kv.length; i += 2) j.put((String) kv[i], kv[i + 1]);
      return j;
    } catch (Exception e) {
      throw new IllegalArgumentException(e);
    }
  }

  static String encode(byte[] data) {
    return Base64.getUrlEncoder().withoutPadding().encodeToString(data);
  }

  static byte[] decode(String data) {
    return Base64.getUrlDecoder().decode(data);
  }

  static String token() {
    byte[] b = new byte[32];
    RANDOM.nextBytes(b);
    return encode(b);
  }

  static String digest(byte[] data) throws GeneralSecurityException {
    return encode(MessageDigest.getInstance("SHA-256").digest(data));
  }

  static String code(String nonce, String pin, String key) throws GeneralSecurityException {
    byte[] b =
        MessageDigest.getInstance("SHA-256")
            .digest((nonce + "." + pin + "." + key).getBytes(UTF_8));
    return String.format(
        Locale.ROOT, "%06d", (((b[0] & 255) << 16) | ((b[1] & 255) << 8) | (b[2] & 255)) % 1000000);
  }

  static byte[] proof(String nonce, String pin, String ticket) {
    return ("Bridge-v1." + nonce + "." + pin + "." + ticket).getBytes(UTF_8);
  }

  static String sign(PrivateKey key, byte[] data) throws GeneralSecurityException {
    Signature s = Signature.getInstance("SHA256withECDSA");
    s.initSign(key);
    s.update(data);
    return encode(s.sign());
  }

  static boolean verify(String key, String proof, byte[] data) throws GeneralSecurityException {
    if (key.length() > 200 || proof.length() > 160) return false;
    Signature s = Signature.getInstance("SHA256withECDSA");
    s.initVerify(KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(decode(key))));
    s.update(data);
    return s.verify(decode(proof));
  }

  static boolean tailnet(InetAddress host) {
    byte[] a = host.getAddress();
    return a.length == 4 && a[0] == 100 && (a[1] & 0xc0) == 64;
  }

  static SSLSocket connect(InetAddress host, int port, String pin) throws Exception {
    if (!host.isSiteLocalAddress() && !host.isLoopbackAddress() && !tailnet(host))
      throw new IOException("Choose a local address");
    // The invitation supplies the exact certificate fingerprint. Never trust a discovery result.
    X509TrustManager trust =
        new X509TrustManager() {
          public X509Certificate[] getAcceptedIssuers() {
            return new X509Certificate[0];
          }

          public void checkClientTrusted(X509Certificate[] c, String auth)
              throws CertificateException {
            throw new CertificateException();
          }

          public void checkServerTrusted(X509Certificate[] c, String auth)
              throws CertificateException {
            if (c == null || c.length != 1) throw new CertificateException("Unexpected chain");
            c[0].checkValidity();
            try {
              if (!digest(c[0].getEncoded()).equals(pin))
                throw new CertificateException("Wrong laptop");
            } catch (GeneralSecurityException e) {
              throw new CertificateException(e);
            }
          }
        };
    SSLContext ctx = SSLContext.getInstance("TLS");
    ctx.init(null, new TrustManager[] {trust}, null);
    SSLSocket s = (SSLSocket) ctx.getSocketFactory().createSocket();
    try {
      s.connect(new InetSocketAddress(host, port), 4500);
      return s;
    } catch (Exception e) {
      s.close();
      throw e;
    }
  }

  static final class Frame {
    final JSONObject h;
    final byte[] body;

    Frame(JSONObject h, byte[] body) {
      this.h = h;
      this.body = body;
    }
  }

  Wire(SSLSocket socket) throws IOException {
    this.socket = socket;
    socket.setEnabledProtocols(new String[] {"TLSv1.3"});
    socket.setSoTimeout(10000);
    socket.setTcpNoDelay(true);
    socket.startHandshake();
    in = new DataInputStream(new BufferedInputStream(socket.getInputStream(), 32768));
    out = new DataOutputStream(new BufferedOutputStream(socket.getOutputStream(), 32768));
    writer = new Thread(this::writeLoop, "bridge-writer");
    writer.setDaemon(true);
    writer.start();
  }

  void send(JSONObject h) {
    send(h, new byte[0]);
  }

  void send(JSONObject h, byte[] body) {
    if (socket.isClosed()) return;
    // Live frames expire quickly. Never let a slow receiver build a backlog.
    String type = h.optString("t");
    if ("video".equals(type) || "stop".equals(type))
      queue.removeIf(
          f ->
              "video".equals(f.h.optString("t"))
                  || ("stop".equals(type) && "audio".equals(f.h.optString("t"))));
    if ("audio".equals(type) && queue.size() >= 6) return;
    if (!queue.offer(new Frame(h, body))) close();
  }

  private void writeLoop() {
    try {
      for (; ; ) {
        Frame p = queue.take();
        byte[] b = p.h.toString().getBytes(UTF_8);
        if (b.length > 32768 || p.body.length > MAX_BODY) throw new IOException("Frame too large");
        writingSince = System.nanoTime();
        out.writeInt(b.length);
        out.writeInt(p.body.length);
        out.write(b);
        out.write(p.body);
        out.flush();
        writingSince = 0;
      }
    } catch (IOException | InterruptedException e) {
      close();
    }
  }

  Frame read() throws Exception {
    int n = in.readInt(), m = in.readInt();
    if (n < 2 || n > 32768 || m < 0 || m > MAX_BODY) throw new IOException("Invalid frame size");
    byte[] a = new byte[n];
    in.readFully(a);
    JSONObject h = new JSONObject(new String(a, UTF_8));
    byte[] b = new byte[m];
    in.readFully(b);
    return new Frame(h, b);
  }

  public void close() {
    writer.interrupt();
    try {
      socket.close();
    } catch (IOException ignored) {
    }
  }
}
