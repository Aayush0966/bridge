package bridge;

import android.content.ContentResolver;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.*;
import java.util.zip.*;

/** Traverse only the user-selected document tree. Reject unsafe archive entries. */
final class Folder {
  static void send(Hub hub, Uri root) {
    hub.peer.enqueue(
        "Bridge folder.zip",
        target -> {
          try (ZipOutputStream zip = new ZipOutputStream(target)) {
            zip.setLevel(1);
            visit(
                hub.getContentResolver(),
                root,
                DocumentsContract.getTreeDocumentId(root),
                "",
                0,
                zip);
          }
        });
  }

  private static void visit(
      ContentResolver resolver, Uri root, String id, String path, int depth, ZipOutputStream zip)
      throws IOException {
    if (depth > 48) throw new IOException("Folder is too deep");
    Uri child = DocumentsContract.buildChildDocumentsUriUsingTree(root, id);
    try (Cursor cursor =
        resolver.query(
            child,
            new String[] {
              Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE
            },
            null,
            null,
            null)) {
      if (cursor == null) throw new IOException("Unreadable folder");
      while (cursor.moveToNext()) {
        String key = cursor.getString(0), name = cursor.getString(1);
        if (name.startsWith(".")) continue;
        String entry = path + Drops.safeName(name);
        if (Document.MIME_TYPE_DIR.equals(cursor.getString(2))) {
          visit(resolver, root, key, entry + "/", depth + 1, zip);
        } else {
          zip.putNextEntry(new ZipEntry(entry));
          Peer.copy(
              resolver.openInputStream(DocumentsContract.buildDocumentUriUsingTree(root, key)),
              zip);
          zip.closeEntry();
        }
      }
    }
  }
}
