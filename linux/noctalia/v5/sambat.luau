--!nonstrict
local dates = require("./sambat-dates.luau")
local names = require("./names.luau")

local weekdays = { "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday" }
local weekdaysNe = { "आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहीबार", "शुक्रबार", "शनिबार" }

local function render()
	local now = os.date("*t")
	local ne = noctalia.getConfig("script") == "nepali"
	local ad = names.date("AD", ne, now.year, now.month, now.day)
	local y, m, d = dates.ad_to_bs(now.year, now.month, now.day)
	barWidget.setGlyph("calendar")
	if not y then
		barWidget.setText(ad)
		barWidget.setTooltip("Nepali date table covers BS 2000–2090")
		return
	end
	local bs = names.date("BS", ne, y, m, d)
	barWidget.setText(if noctalia.getConfig("calendar") == "AD" then ad else bs)
	local weekday = (if ne then weekdaysNe else weekdays)[now.wday]
	barWidget.setTooltip(weekday .. "  ·  " .. bs .. " BS  ·  " .. ad .. " AD\n" .. names.date("BS", not ne, y, m, d))
end

noctalia.setUpdateInterval(60000)
render()

function update()
	noctalia.setUpdateInterval(60000)
	render()
end

function onClick()
	noctalia.togglePanel("lowkeybuilds/bridge:calendar")
end
