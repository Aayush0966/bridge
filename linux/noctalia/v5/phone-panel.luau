--!nonstrict
-- Bridge phone panel. The daemon and CLI do the work; this is only buttons + status.
-- Design: apricot silk on espresso. Researched elegant palettes (apricot
-- silk, pearl champagne) point the same way: softened warm neutrals, a
-- grounded espresso dark, one restrained apricot accent. No green, red or
-- blue primary; mint is kept strictly for "live" state. Actions stay
-- grouped list rows with hairline dividers instead of a grid of identical
-- tiles. Two columns of groups so everything fits at once, no scrolling.
-- Pairing QR replaces the groups instead of pushing the panel taller. The
-- Sambat calendar shares this ground; its seasonal accent stays its own.
local bridge = '"$HOME/.local/bin/bridge"'
local state = {}
local note = nil
local qrRows = nil
local code = ""
local address = ""

local function palette()
  if noctalia.isDarkMode() then
    return { base = "#241b1e", layer = "#32262b", layer2 = "#40313a", ink = "#f7ede6",
      muted = "#c4afa8", line = "#4e3d44", accent = "#e9bfa8", onAccent = "#332016",
      glyph = "#efcdbb", signal = "#5ee0a0" }
  end
  return { base = "#f7efe8", layer = "#fff9f3", layer2 = "#efe0d2", ink = "#33241f",
    muted = "#7a655c", line = "#e0cdbb", accent = "#9a5b3c", onAccent = "#fff6ee",
    glyph = "#8a4f33", signal = "#147a4d" }
end

local function quote(text)
  return "'" .. string.gsub(text, "'", "'\\''") .. "'"
end

local function render()
  local c = palette()
  local online = state.online == true
  local battery = if online and (state.battery or -1) >= 0 then tostring(state.battery) .. "%" else ""
  local peer = if state.peer and state.peer ~= "" then state.peer else "Phone"
  local status = state.activity or (if online then "Connected" else "Offline")
  if battery ~= "" and not state.activity then status ..= " · battery " .. battery end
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

  -- One list row inside a group: glyph and title. No chevron: these rows
  -- run an action directly, they do not open a submenu. Hint in tooltip.
  local function row(key, icon, text, hint, cmd, tip, done)
    return ui.row({
      key = key, height = 45, paddingH = 14, align = "center", gap = 12,
      tooltip = tip or hint,
      onClick = function() run(text, cmd, done) end,
    }, {
      ui.glyph({ name = icon, size = 18, color = c.glyph }),
      ui.label({ text = text, fontSize = 14, maxLines = 1, color = c.ink, fontWeight = "medium" }),
    })
  end

  local function divider()
    return ui.row({ paddingH = 14 }, { ui.box({ height = 1, flexGrow = 1, fill = c.line }) })
  end

  -- A titled group surface holding divider-separated rows.
  local function group(title, rows)
    local children = {}
    for i, r in ipairs(rows) do
      if i > 1 then table.insert(children, divider()) end
      table.insert(children, r)
    end
    return ui.column({ gap = 7, flexGrow = 1 }, {
      ui.label({ text = title, fontSize = 12, color = c.muted, fontWeight = "medium" }),
      ui.column({ fill = c.layer, radius = 16, clip = true }, children),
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
      paddingH = 14, paddingV = 3, fill = c.layer, radius = 14, flexGrow = 1,
    }, { ui.input({
      key = key, value = value, placeholder = hint, height = 40, fontSize = 14,
      frameVisible = false, onChange = onChange, onSubmit = onSubmit,
    }) })
  end

  local function button(key, text, onClick)
    return ui.row({
      key = key, height = 46, paddingH = 20, align = "center", justify = "center",
      radius = 14, fill = c.accent, onClick = onClick,
    }, { ui.label({ text = text, fontSize = 14, color = c.onAccent, fontWeight = "bold" }) })
  end

  local header = ui.row({ align = "center", gap = 12 }, {
    ui.row({
      width = 44, height = 44, align = "center", justify = "center", radius = 14,
      fill = if online then c.signal else c.layer2,
    }, { ui.glyph({
      name = if state.input then "mouse" else "device-mobile", size = 22,
      color = if online then c.onAccent else c.muted,
    }) }),
    ui.column({ gap = 1 }, {
      ui.label({ text = peer, fontSize = 18, maxLines = 1, color = c.ink, fontWeight = "bold" }),
      ui.label({ text = note or status, fontSize = 12, maxLines = 1,
        color = if note then c.signal else c.muted }),
    }),
    ui.spacer({ flexGrow = 1 }),
    ui.row({
      height = 30, paddingH = 12, align = "center", gap = 7, radius = 15, fill = c.layer,
    }, {
      ui.box({ width = 8, height = 8, radius = 4,
        fill = if online then c.signal else c.muted }),
      ui.label({ text = if battery ~= "" then battery
        elseif online then "Online" else "Offline",
        fontSize = 12, color = c.ink, fontWeight = "medium" }),
    }),
    ui.row({
      key = "close", width = 34, height = 34, align = "center", justify = "center", radius = 17,
      fill = c.layer, onClick = panel.close, tooltip = "Close",
    }, { ui.glyph({ name = "x", size = 16, color = c.muted }) }),
  })

  -- Pairing view replaces the groups so the QR never needs scrolling.
  if qrRows and #qrRows > 0 then
    local size = math.max(4, math.floor(320 / #qrRows[1]))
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
    panel.render(ui.column({ padding = 18, gap = 12, fill = c.base, radius = 20, clip = true, flexGrow = 1 }, {
      header,
      ui.column({ gap = 6, align = "center" }, {
        ui.label({ text = "Scan with the phone", fontSize = 17, color = c.ink, fontWeight = "bold" }),
        ui.label({
          text = "Wireless debugging → Pair device with QR code",
          fontSize = 13, color = c.muted,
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
        key = "pair-back", height = 46, align = "center", justify = "center", radius = 14,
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
    -- Primary pair: mirror takes the width, ring sits beside it.
    ui.row({ gap = 8, align = "center" }, {
      ui.row({
        key = "mirror", height = 54, paddingH = 16, align = "center", gap = 11, flexGrow = 1,
        fill = c.accent, radius = 16,
        tooltip = "Whole phone in a window you can click and type in",
        onClick = function()
          run("Phone screen", bridge .. " " .. mirrorCmd, "Phone screen open — click it to control")
        end,
      }, {
        ui.glyph({ name = "device-mobile", size = 22, color = c.onAccent }),
        ui.column({ gap = 1 }, {
          ui.label({ text = "Phone screen", fontSize = 15, color = c.onAccent, fontWeight = "bold" }),
          ui.label({ text = "See and control your phone", fontSize = 12, color = c.onAccent }),
        }),
      }),
      ui.row({
        key = "ring", width = 132, height = 54, align = "center", justify = "center", gap = 8,
        fill = c.layer, radius = 16, tooltip = "Make the phone ring so you can find it",
        onClick = function() run("Ring phone", bridge .. " ring", "Phone is ringing") end,
      }, {
        ui.glyph({ name = "bell", size = 19, color = c.glyph }),
        ui.label({ text = "Ring", fontSize = 14, color = c.ink, fontWeight = "medium" }),
      }),
    }),
  }
  if state.input then
    table.insert(items, ui.row({
      key = "disarm", height = 46, paddingH = 14, align = "center", gap = 11,
      fill = c.layer, radius = 14, tooltip = "Stop sending this laptop's mouse and keyboard to the phone",
      onClick = function() run("Stop phone input", bridge .. " disarm", "Phone input stopped") end,
    }, {
      ui.glyph({ name = "mouse-off", size = 18, color = c.signal }),
      ui.label({ text = "Stop phone input", fontSize = 14, color = c.ink, fontWeight = "medium" }),
      ui.spacer({ flexGrow = 1 }),
      ui.label({ text = "Armed now", fontSize = 12, color = c.muted }),
    }))
  end

  table.insert(items, ui.row({ gap = 12, align = "start" }, {
    group("Send to phone", {
      row("send", "upload", "Send files", "Files to phone",
        "bash -c 'files=$(zenity --file-selection --multiple --separator=\"\\n\" --title=\"Send to phone\") || exit 0; "
          .. "printf \"%s\\n\" \"$files\" | while IFS= read -r f; do " .. bridge .. " send \"$f\"; done'",
        nil, "Files sent to phone"),
      row("share", "clipboard", "Share clipboard", "Copied text to phone",
        "bash -c 'text=$(wl-paste -n) || exit 1; [ -n \"$text\" ] || exit 1; "
          .. "printf %s \"$text\" | " .. bridge .. " share'",
        "Copy text first, then tap this", "Clipboard sent to phone"),
      row("install", "package", "Install APK", "On the phone",
        "bash -c 'apk=$(zenity --file-selection --title=\"Install APK on phone\" "
          .. "--file-filter=\"APK | *.apk\") || exit 0; " .. bridge .. " install \"$apk\"'",
        nil, "APK installed on phone"),
      row("shot", "camera", "Screenshot", "Phone to clipboard", bridge .. " shot", nil,
        "Screenshot copied to clipboard"),
    }),
    group("On the phone", {
      row("apps", "layout-grid", "Phone apps", "Add apps to launcher",
        bridge .. " apps --menu", "Each phone app opens in its own window from the launcher",
        "Phone apps added to launcher"),
      row("bridge-app", "settings", "Bridge app", "Open on phone",
        bridge .. " app Bridge",
        "Opens the Bridge app itself, for its settings: control, notifications, clipboard",
        "Bridge app open"),
      row("remove-apps", "layout-grid-remove", "Clear launcher apps", "Remove phone apps",
        bridge .. " apps --no-menu", nil, "Phone apps removed from launcher"),
      row("restart", "refresh", "Restart daemon", "Bridge service",
        "systemctl --user restart bridge", nil, "Bridge daemon restarted"),
    }),
  }))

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
    table.insert(items, ui.row({ gap = 8, align = "center" }, {
      ui.row({
        key = "pair", height = 46, paddingH = 14, align = "center", gap = 11, flexGrow = 1,
        fill = c.layer, radius = 14, tooltip = "Pair wireless debugging with a QR code",
        onClick = pair,
      }, {
        ui.glyph({ name = "qrcode", size = 18, color = c.accent }),
        ui.label({ text = "Pair with QR", fontSize = 14, color = c.ink, fontWeight = "medium" }),
      }),
      field("code", code, "Six-digit code",
        function(value) code = value end, pairCode),
      button("pair-code", "Pair", pairCode),
    }))
  elseif not state.input then
    local function utility(key, icon, text, cmd, done)
      return ui.row({
        key = key, height = 38, align = "center", justify = "center", gap = 7, flexGrow = 1,
        fill = c.layer, radius = 12, onClick = function() run(text, cmd, done) end,
      }, {
        ui.glyph({ name = icon, size = 15, color = c.muted }),
        ui.label({ text = text, fontSize = 13, color = c.ink, fontWeight = "medium" }),
      })
    end
    table.insert(items, ui.row({ gap = 8, align = "center" }, {
      utility("logs", "terminal", "Phone logs", "kitty -e " .. bridge .. " logs"),
      utility("shell", "terminal-2", "Phone shell", "kitty -e " .. bridge .. " shell"),
    }))
  end

  table.insert(items, ui.spacer({ flexGrow = 1 }))
  if not state.input then
    table.insert(items, ui.label({
      text = "Mirror options live in plugin settings. Turn wireless debugging off on public Wi-Fi.",
      fontSize = 12, color = c.muted, maxLines = 2,
    }))
  end

  panel.render(ui.column({ padding = 18, gap = 10, fill = c.base, radius = 20, clip = true, flexGrow = 1 }, items))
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
