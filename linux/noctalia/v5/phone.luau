--!nonstrict
-- Only the redacted indicator feed enters the shell. All commands are fixed.
local bridge = '"$HOME/.local/bin/bridge"'
local online = false
local armed = false

local function render(s)
  online = s.online == true
  armed = s.input == true
  local battery = if online and (s.battery or -1) >= 0 then tostring(s.battery) .. "%" else ""
  local label = s.activity or (if battery ~= "" then battery elseif online then "Connected" else "Offline")
  barWidget.setGlyph(if armed then "mouse" else "device-mobile")
  barWidget.setText((if armed then "Input · " else "") .. label)
  local tips = "Bridge · " .. label .. "\nClick to open"
  if online then tips ..= " · Middle-click to ring" end
  if armed then tips ..= " · Right-click to stop input" end
  barWidget.setTooltip(tips)
end

render({})
noctalia.runStream("exec " .. bridge .. " watch-shell", function(line)
  local info = noctalia.json.decode(line)
  if type(info) == "table" then render(info) end
end)

function onClick()
  noctalia.togglePanel("lowkeybuilds/bridge:phone-panel")
end

function onMiddleClick()
  if online then noctalia.runAsync(bridge .. " ring") end
end

function onRightClick()
  if armed then noctalia.runAsync(bridge .. " disarm") else noctalia.togglePanel("lowkeybuilds/bridge:phone-panel") end
end
