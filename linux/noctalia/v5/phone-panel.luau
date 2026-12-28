--!nonstrict
-- Bridge phone panel. The daemon and CLI do the work; this is only buttons + status.
-- Wide two-column grid: everything fits at once, no scrolling. Pairing QR
-- replaces the grid instead of pushing it taller.
local bridge = '"$HOME/.local/bin/bridge"'
local state = {}
local note = nil
local qrRows = nil
local code = ""
local address = ""

local function palette()
  if noctalia.isDarkMode() then
    return { base = "#131920", layer = "#1e2731", layer2 = "#26313d", ink = "#f0f5fa",
      muted = "#abb9c8", line = "#35404b", accent = "#7fd4c1", onAccent = "#10231d" }
  end
  return { base = "#f8fafc", layer = "#eaf0f5", layer2 = "#dde7ef", ink = "#192736",
    muted = "#536577", line = "#d6dfe8", accent = "#11675c", onAccent = "#ffffff" }
end

local function quote(text)
  return "'" .. string.gsub(text, "'", "'\\''") .. "'"
end

local function render()
  local c = palette()
  local online = state.online == true
  local battery = if online and (state.battery or -1) >= 0 then tostring(state.battery) .. "%" else ""
  local status = state.activity or (if online then "Connected" else "Offline")
  if state.peer and state.peer ~= "" then status ..= " · " .. state.peer end
  if battery ~= "" and not state.activity then status ..= " · " .. battery end
  if state.input then status = "Input on · " .. status end
  if state.paired == false then status = "No phone paired yet" end

  -- Run and report the result in the header, so a click never looks dead:
  -- "Share clipboard…" becomes "Clipboard sent to phone" (or the failure).
  local function run(text, cmd, done)
    note = text .. "…"
    render()
    if not done then
      noctalia.runAsync(cmd)
      return
    end
    noctalia.runStream("bash -c " .. quote("(" .. cmd .. "); echo __bridge_done__:$?"),
      function(line)
        local code = string.match(line, "^__bridge_done__:(%d+)$")
        if code then
          note = if code == "0" then done else text .. " failed — is the phone connected?"
        elseif line ~= "" then
          note = line
        end
        render()
      end)
  end

  -- One tile: icon chip + title + hint. Tiles pair up into grid rows.
  local function tile(key, icon, text, hint, cmd, tip, done)
    return ui.row({
      key = key, height = 46, paddingH = 10, align = "center", gap = 10, flexGrow = 1,
      fill = c.layer, radius = 14, tooltip = tip or hint,
      onClick = function() run(text, cmd, done) end,
    }, {
      ui.row({
        width = 32, height = 32, align = "center", justify = "center", radius = 10,
        fill = c.layer2,
      }, { ui.glyph({ name = icon, size = 17, color = c.ink }) }),
      ui.column({ gap = 1 }, {
        ui.label({ text = text, fontSize = 14, maxLines = 1,
          color = c.ink, fontWeight = "medium" }),
        ui.label({ text = hint, fontSize = 11, maxLines = 1,
          color = c.muted }),
      }),
    })
  end

  local function pair()
    qrRows = nil
    note = "On the phone: Bridge notification → Wireless debugging → Pair device with QR code, then scan."
    render()
    noctalia.runStream("exec " .. bridge .. " link --json", function(line)
      local info = noctalia.json.decode(line)
      if type(info) == "table" and type(info.rows) == "table" then
        qrRows = info.rows
      elseif string.find(line, "Linked") then
        qrRows = nil
        note = line
      elseif line ~= "" then
        note = line
      end
      render()
    end)
  end

  local function pairCode()
    if not string.match(code, "^%d%d%d%d%d%d$") then
      note = "Enter the six digits shown on the phone."
      render()
      return
    end
    qrRows = nil
    run("Pairing", bridge .. " link " .. code, "Paired")
  end

  local function field(key, value, hint, onChange, onSubmit)
    return ui.column({
      paddingH = 12, paddingV = 3, fill = c.layer, radius = 14, flexGrow = 1,
    }, { ui.input({
      key = key, value = value, placeholder = hint, height = 40, fontSize = 14,
      frameVisible = false, onChange = onChange, onSubmit = onSubmit,
    }) })
  end

  local function button(key, text, onClick)
    return ui.row({
      key = key, height = 46, paddingH = 18, align = "center", justify = "center",
      radius = 14, fill = c.accent, onClick = onClick,
    }, { ui.label({ text = text, fontSize = 14, color = c.onAccent, fontWeight = "bold" }) })
  end

  local function section(text)
    return ui.row({ align = "center", gap = 10, height = 18 }, {
      ui.label({ text = text, fontSize = 11, color = c.accent, fontWeight = "bold" }),
      ui.box({ height = 1, flexGrow = 1, fill = c.line }),
    })
  end

  local function grid(a, b)
    return ui.row({ gap = 8, align = "center" }, { a, b or ui.spacer({ flexGrow = 1 }) })
  end

  local header = ui.row({ align = "center", gap = 10 }, {
    ui.row({
      width = 38, height = 38, align = "center", justify = "center", radius = 12, fill = c.accent,
    }, { ui.glyph({
      name = if state.input then "mouse" else "device-mobile", size = 20, color = c.onAccent,
    }) }),
    ui.column({ gap = 1 }, {
      ui.label({ text = "Bridge", fontSize = 18, color = c.ink, fontWeight = "bold" }),
      ui.label({ text = note or status, fontSize = 12, maxLines = 1,
        color = if note then c.accent else c.muted }),
    }),
    ui.spacer({ flexGrow = 1 }),
    ui.row({
      height = 28, paddingH = 10, align = "center", gap = 6, radius = 14, fill = c.layer,
    }, {
      ui.box({ width = 8, height = 8, radius = 4,
        fill = if online then c.accent else c.muted }),
      ui.label({ text = if battery ~= "" then battery
        elseif online then "Online" else "Offline",
        fontSize = 12, color = c.ink, fontWeight = "medium" }),
    }),
    ui.row({
      key = "close", width = 32, height = 32, align = "center", justify = "center", radius = 16,
      fill = c.layer, onClick = panel.close, tooltip = "Close",
    }, { ui.glyph({ name = "x", size = 16, color = c.muted }) }),
  })

  -- Pairing view replaces the grid so the QR never needs scrolling.
  if qrRows and #qrRows > 0 then
    local size = math.max(4, math.floor(340 / #qrRows[1]))
    local rows = {}
    for _, line in ipairs(qrRows) do
      local cells = {}
      for i = 1, #line do
        table.insert(cells, ui.box({
          width = size, height = size,
          fill = if string.sub(line, i, i) == "1" then "#000000" else "#ffffff",
        }))
      end
      table.insert(rows, ui.row({ gap = 0, justify = "center" }, cells))
    end
    panel.render(ui.column({ padding = 16, gap = 12, fill = c.base, radius = 20, clip = true }, {
      header,
      ui.column({ gap = 6, align = "center" }, {
        ui.label({ text = "Scan with the phone", fontSize = 16, color = c.ink, fontWeight = "bold" }),
        ui.label({
          text = "Wireless debugging → Pair device with QR code",
          fontSize = 12, color = c.muted,
        }),
      }),
      ui.column({
        padding = 14, gap = 0, fill = "#ffffff", radius = 16, align = "center",
      }, rows),
      ui.row({ gap = 8, align = "center" }, {
        field("code", code, "Or type the six-digit code",
          function(value) code = value end, pairCode),
        button("pair-code", "Pair", pairCode),
      }),
      ui.row({
        key = "pair-back", height = 44, align = "center", justify = "center", radius = 14,
        fill = c.layer,
        onClick = function() qrRows = nil; note = nil; render() end,
      }, { ui.label({ text = "Back", fontSize = 14, color = c.ink, fontWeight = "medium" }) }),
    }))
    return
  end

  local mirrorCmd = "mirror"
  if noctalia.getConfig("mirrorDark") then mirrorCmd ..= " --dark" end
  if noctalia.getConfig("mirrorPin") then mirrorCmd ..= " --pin" end
  if noctalia.getConfig("mirrorTile") then mirrorCmd ..= " --tile" end

  local items = {
    header,
    section("PHONE"),
    grid(
      tile("mirror", "device-mobile", "Phone screen", "See and control phone",
        bridge .. " " .. mirrorCmd, "Whole phone in a window you can click and type in",
        "Phone screen open — click it to control"),
      tile("apps", "layout-grid", "Phone apps", "Add apps to launcher",
        bridge .. " apps --menu", "Each phone app opens in its own window from the launcher",
        "Phone apps added to launcher")),
    grid(
      tile("ring", "bell", "Ring phone", "Find it", bridge .. " ring", nil,
        "Phone is ringing"),
      tile("bridge-app", "settings", "Bridge app", "Open on phone",
        bridge .. " app Bridge",
        "Opens the Bridge app itself, for its settings: control, notifications, clipboard",
        "Bridge app open")),
  }
  if state.input then
    table.insert(items, tile("disarm", "mouse-off", "Stop phone input", "Input is armed",
      bridge .. " disarm", nil, "Phone input stopped"))
  end

  table.insert(items, section("SEND"))
  table.insert(items, grid(
    tile("send", "upload", "Send files", "Files to phone",
      "bash -c 'files=$(zenity --file-selection --multiple --separator=\"\\n\" --title=\"Send to phone\") || exit 0; "
        .. "printf \"%s\\n\" \"$files\" | while IFS= read -r f; do " .. bridge .. " send \"$f\"; done'",
      nil, "Files sent to phone"),
    tile("share", "clipboard", "Share clipboard", "Text to phone",
      "bash -c 'text=$(wl-paste -n) || exit 1; [ -n \"$text\" ] || exit 1; "
        .. "printf %s \"$text\" | " .. bridge .. " share'",
      "Copy text first, then tap this", "Clipboard sent to phone")))
  table.insert(items, grid(
    tile("shot", "camera", "Screenshot", "Phone to clipboard", bridge .. " shot", nil,
      "Screenshot copied to clipboard"),
    tile("install", "package", "Install APK", "On the phone",
      "bash -c 'apk=$(zenity --file-selection --title=\"Install APK on phone\" "
        .. "--file-filter=\"APK | *.apk\") || exit 0; " .. bridge .. " install \"$apk\"'",
      nil, "APK installed on phone")))
  table.insert(items, ui.row({ align = "center", gap = 8 }, {
    field("address", address, "Link or :3000 to open on phone",
      function(value) address = value end,
      function()
        if address ~= "" then run("Opening on phone", bridge .. " open " .. quote(address), "Opened on phone") end
      end),
    button("open", "Open", function()
      if address ~= "" then run("Opening on phone", bridge .. " open " .. quote(address), "Opened on phone") end
    end),
  }))

  if state.paired == false then
  table.insert(items, section("PAIRING"))
  table.insert(items, ui.row({ gap = 8, align = "center" }, {
    ui.row({
      key = "pair", height = 46, paddingH = 10, align = "center", gap = 10, flexGrow = 1,
      fill = c.layer, radius = 14, tooltip = "Pair wireless debugging with a QR code",
      onClick = pair,
    }, {
      ui.row({
        width = 32, height = 32, align = "center", justify = "center", radius = 10, fill = c.layer2,
      }, { ui.glyph({ name = "qrcode", size = 17, color = c.ink }) }),
      ui.column({ gap = 1 }, {
        ui.label({ text = "Pair with QR", fontSize = 14, color = c.ink, fontWeight = "medium" }),
        ui.label({ text = "Scan with phone", fontSize = 11, color = c.muted }),
      }),
    }),
    field("code", code, "Six-digit code",
      function(value) code = value end, pairCode),
    button("pair-code", "Pair", pairCode),
  }))
  end

  table.insert(items, section("MORE"))
  table.insert(items, grid(
    tile("logs", "terminal", "Phone logs", "In a terminal", "kitty -e " .. bridge .. " logs"),
    tile("shell", "terminal-2", "Phone shell", "In a terminal", "kitty -e " .. bridge .. " shell")))
  table.insert(items, grid(
    tile("remove-apps", "layout-grid-remove", "Clear launcher apps", "Remove phone apps",
      bridge .. " apps --no-menu", nil, "Phone apps removed from launcher"),
    tile("restart", "refresh", "Restart daemon", "Bridge service",
      "systemctl --user restart bridge", nil, "Bridge daemon restarted")))
  if not state.input then
    table.insert(items, ui.label({
      text = "Mirror options are in Noctalia plugin settings for Bridge. "
        .. "Wireless debugging is paired to this laptop only; turn it off on public Wi-Fi.",
      fontSize = 11, color = c.muted, maxLines = 2,
    }))
  end

  panel.render(ui.column({ padding = 16, gap = 6, fill = c.base, radius = 20, clip = true }, items))
end

function onOpen()
  note = nil
  qrRows = nil
  render()
  noctalia.runStream("exec " .. bridge .. " watch-shell", function(line)
    local info = noctalia.json.decode(line)
    if type(info) == "table" then
      state = info
      render()
    end
  end)
end

function onClose()
  note = nil
  qrRows = nil
end
