--!nonstrict
-- Bridge phone panel. The daemon does the work; this is only buttons + status.
local bridge = '"$HOME/.local/bin/bridge"'
local state = {}
local note = nil

local function render()
  local online = state.online == true
  local battery = if online and (state.battery or -1) >= 0 then tostring(state.battery) .. "%" else ""
  local status = state.activity or (if online then "Connected" else "Offline")
  if battery ~= "" and not state.activity then status ..= " · " .. battery end
  if state.input then status = "Input on · " .. status end

  local function action(key, icon, text, cmd, tip)
    return ui.row({
      key = key, height = 40, paddingH = 12, align = "center", gap = 8,
      fill = "#1e2731", radius = 12, tooltip = tip,
      onClick = function()
        note = text .. "…"
        render()
        noctalia.runAsync(bridge .. " " .. cmd)
      end,
    }, {
      ui.glyph({ name = icon, size = 17, color = "#f0f5fa" }),
      ui.label({ text = text, fontSize = 14, color = "#f0f5fa", fontWeight = "medium" }),
    })
  end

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
    action("mirror", "device-mobile", "Phone screen", "mirror", "See and control the whole phone"),
    action("apps", "layout-grid", "Refresh phone apps in launcher", "apps --menu", "Phone apps appear in the app launcher"),
    action("ring", "bell", "Ring phone", "ring"),
    if state.input
      then action("disarm", "mouse-off", "Stop phone input", "disarm")
      else ui.label({
        text = "Tip: open a phone app from the launcher. Closing its window ends it on the phone too.",
        fontSize = 12, color = "#abb9c8", maxLines = 3,
      }),
    if note then ui.label({ text = note, fontSize = 12, color = "#7fd4c1" }) else ui.spacer({}),
    ui.spacer({ flexGrow = 1 }),
    ui.label({
      text = "Wireless debugging stays paired to this laptop only. Turn it off on public Wi-Fi.",
      fontSize = 12, color = "#abb9c8", maxLines = 3,
    }),
  }))
end

function onOpen()
  note = nil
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
end
