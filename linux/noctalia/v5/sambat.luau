--!nonstrict
local dates = require("./sambat-dates.luau")
local names = require("./names.luau")

local weekdays = { "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday" }
local weekdaysNe = { "आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहीबार", "शुक्रबार", "शनिबार" }

local function render()
	local now = os.date("*t")
	-- Tick just after each minute boundary so the time never lags a minute.
	noctalia.setUpdateInterval((60 - now.sec) * 1000 + 100)
	local ne = noctalia.getConfig("script") == "nepali"
	local ad = names.date("AD", ne, now.year, now.month, now.day)
	local y, m, d = dates.ad_to_bs(now.year, now.month, now.day)
	-- Bar shows date, month and time only: no calendar glyph, no year.
	local time = names.number(string.format("%02d:%02d", now.hour, now.min), ne)
	if not y then
		local short = names.number(now.day, ne) .. " " .. names.month("AD", now.month, ne)
		barWidget.setText(short .. "  ·  " .. time)
		barWidget.setTooltip("Nepali date table covers BS 2000–2090")
		return
	end
	local bs = names.date("BS", ne, y, m, d)
	local short = if noctalia.getConfig("calendar") == "AD"
		then names.number(now.day, ne) .. " " .. names.month("AD", now.month, ne)
		else names.number(d, ne) .. " " .. names.month("BS", m, ne)
	barWidget.setText(short .. "  ·  " .. time)
	local weekday = (if ne then weekdaysNe else weekdays)[now.wday]
	barWidget.setTooltip(weekday .. "  ·  " .. bs .. " BS  ·  " .. ad .. " AD\n" .. names.date("BS", not ne, y, m, d))
end

render()

function update()
	render()
end

function onClick()
	noctalia.togglePanel("lowkeybuilds/bridge:calendar")
end
