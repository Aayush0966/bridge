--!nonstrict
-- Bridge phone panel. The daemon and CLI do the work; this is only buttons + status.
local bridge = '"$HOME/.local/bin/bridge"'
local state = {}
local note = nil
local qrRows = nil
local code = ""
local address = ""

local function quote(text)
  return "'" .. string.gsub(text, "'", "'\\''") .. "'"
end

local function render()
  local online = state.online == true
  local battery = if online and (state.battery or -1) >= 0 then tostring(state.battery) .. "%" else ""
  local status = state.activity or (if online then "Connected" else "Offline")
  if state.peer and state.peer ~= "" then status ..= " · " .. state.peer end
  if battery ~= "" and not state.activity then status ..= " · " .. battery end
  if state.input then status = "Input on · " .. status end
  if state.paired == false then status = "No phone paired yet" end

  local function run(text, cmd)
    note = text .. "…"
    render()
    noctalia.runAsync(cmd)
  end

  local function action(key, icon, text, cmd, tip)
    return ui.row({
      key = key, height = 40, paddingH = 12, align = "center", gap = 8,
      fill = "#1e2731", radius = 12, tooltip = tip,
      onClick = function() run(text, cmd) end,
    }, {
      ui.glyph({ name = icon, size = 17, color = "#f0f5fa" }),
      ui.label({ text = text, fontSize = 14, color = "#f0f5fa", fontWeight = "medium" }),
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
    run("Pairing", bridge .. " link " .. code)
  end

  local function field(key, value, hint, onChange, onSubmit)
    return ui.column({
      paddingH = 10, paddingV = 3, fill = "#1e2731", radius = 12, flexGrow = 1,
    }, { ui.input({
      key = key, value = value, placeholder = hint, height = 34, fontSize = 14,
      frameVisible = false, onChange = onChange, onSubmit = onSubmit,
    }) })
  end

  local function section(text)
    return ui.label({ text = text, fontSize = 12, color = "#7fd4c1", fontWeight = "bold" })
  end

  local mirrorCmd = "mirror"
  if noctalia.getConfig("mirrorDark") then mirrorCmd ..= " --dark" end
  if noctalia.getConfig("mirrorPin") then mirrorCmd ..= " --pin" end
  if noctalia.getConfig("mirrorTile") then mirrorCmd ..= " --tile" end

  local items = {
    section("PHONE"),
    action("mirror", "device-mobile", "Phone screen", bridge .. " " .. mirrorCmd,
      "See and control the whole phone"),
    action("apps", "layout-grid", "Refresh phone apps in launcher", bridge .. " apps --menu",
      "Phone apps appear in the app launcher"),
    action("ring", "bell", "Ring phone", bridge .. " ring"),
    action("phone-settings", "settings", "Bridge settings on phone", bridge .. " app Bridge",
      "Phone-side Bridge settings: control, notifications, clipboard"),
  }
  if state.input then
    table.insert(items, action("disarm", "mouse-off", "Stop phone input", bridge .. " disarm"))
  end

  table.insert(items, section("SEND"))
  table.insert(items, action("send", "upload", "Send files to phone",
    "bash -c 'files=$(zenity --file-selection --multiple --separator=\"\\n\" --title=\"Send to phone\") || exit 0; "
      .. "printf \"%s\\n\" \"$files\" | while IFS= read -r f; do " .. bridge .. " send \"$f\"; done'"))
  table.insert(items, action("share", "clipboard", "Share clipboard text to phone",
    "wl-paste -n | " .. bridge .. " share"))
  table.insert(items, action("shot", "camera", "Phone screenshot to clipboard", bridge .. " shot"))
  table.insert(items, action("install", "package", "Install APK on phone",
    "bash -c 'apk=$(zenity --file-selection --title=\"Install APK on phone\" "
      .. "--file-filter=\"APK | *.apk\") || exit 0; " .. bridge .. " install \"$apk\"'"))
  table.insert(items, ui.row({ align = "center", gap = 8 }, {
    field("address", address, "Link or :3000 to open on phone",
      function(value) address = value end,
      function()
        if address ~= "" then run("Opening on phone", bridge .. " open " .. quote(address)) end
      end),
    ui.row({
      key = "open", height = 40, paddingH = 14, align = "center", radius = 12, fill = "#1e2731",
      onClick = function()
        if address ~= "" then run("Opening on phone", bridge .. " open " .. quote(address)) end
      end,
    }, { ui.label({ text = "Open", fontSize = 14, color = "#f0f5fa", fontWeight = "medium" }) }),
  }))

  table.insert(items, section("PAIRING"))
  table.insert(items, ui.row({
    key = "pair", height = 40, paddingH = 12, align = "center", gap = 8,
    fill = "#1e2731", radius = 12, tooltip = "Pair wireless debugging with a QR code",
    onClick = pair,
  }, {
    ui.glyph({ name = "qrcode", size = 17, color = "#f0f5fa" }),
    ui.label({ text = "Pair phone with QR code", fontSize = 14, color = "#f0f5fa", fontWeight = "medium" }),
  }))
  if qrRows and #qrRows > 0 then
    local size = math.max(4, math.floor(300 / #qrRows[1]))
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
    table.insert(items, ui.column({
      padding = 10, gap = 0, fill = "#ffffff", radius = 12, align = "center",
    }, rows))
  end
  table.insert(items, ui.row({ align = "center", gap = 8 }, {
    field("code", code, "Six-digit pairing code",
      function(value) code = value end, pairCode),
    ui.row({
      key = "pair-code", height = 40, paddingH = 14, align = "center", radius = 12, fill = "#1e2731",
      onClick = pairCode,
    }, { ui.label({ text = "Pair", fontSize = 14, color = "#f0f5fa", fontWeight = "medium" }) }),
  }))

  table.insert(items, section("MORE"))
  table.insert(items, action("logs", "terminal", "Phone logs", "kitty -e " .. bridge .. " logs"))
  table.insert(items, action("shell", "terminal-2", "Phone shell", "kitty -e " .. bridge .. " shell"))
  table.insert(items, action("remove-apps", "layout-grid-remove", "Remove phone apps from launcher",
    bridge .. " apps --no-menu"))
  table.insert(items, action("restart", "refresh", "Restart Bridge daemon",
    "systemctl --user restart bridge"))
  table.insert(items, ui.label({
    text = "Mirror options (dark screen, pin, tile) are in Noctalia plugin settings for Bridge. "
      .. "Wireless debugging stays paired to this laptop only; turn it off on public Wi-Fi.",
    fontSize = 12, color = "#abb9c8", maxLines = 4,
  }))

  panel.render(ui.column({ padding = 14, gap = 10, fill = "#131920", radius = 20, clip = true }, {
    ui.row({ align = "center", gap = 8 }, {
      ui.glyph({ name = if state.input then "mouse" else "device-mobile", size = 20, color = "#7fd4c1" }),
      ui.label({ text = "Bridge", fontSize = 19, color = "#f0f5fa", fontWeight = "bold" }),
      ui.spacer({ flexGrow = 1 }),
      ui.row({
        key = "close", width = 32, height = 32, align = "center", justify = "center", radius = 16,
        onClick = panel.close, tooltip = "Close",
      }, { ui.glyph({ name = "x", size = 16, color = "#abb9c8" }) }),
    }),
    ui.label({ text = status, fontSize = 14, color = "#abb9c8" }),
    if note then ui.label({ text = note, fontSize = 12, color = "#7fd4c1", maxLines = 3 })
      else ui.box({ height = 0 }),
    ui.scroll({ key = "phone-actions", flexGrow = 1 }, { ui.column({ gap = 8 }, items) }),
  }))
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
