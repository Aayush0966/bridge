--!nonstrict
-- Sambat — today's Nepali (Bikram Sambat) date in the top bar.
-- Computed locally from the vendored BS month table: no API, no network,
-- no helper binary. The date logic lives in ./sambat-dates.luau.

local dates = require("./sambat-dates.luau")

-- Month names, the same spellings the Sambat site shows.
local MONTHS_LATIN = {
	"Baisakh", "Jestha", "Asar", "Shrawan", "Bhadra", "Ashoj",
	"Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra",
}
local MONTHS_NEPALI = {
	"वैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज",
	"कात्तिक", "मंसिर", "पुष", "माघ", "फागुन", "चैत",
}
local WEEKDAYS = {
	"Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
}
local MONTHS_EN = {
	"January", "February", "March", "April", "May", "June",
	"July", "August", "September", "October", "November", "December",
}
local DEV_DIGITS = { "०", "१", "२", "३", "४", "५", "६", "७", "८", "९" }

-- 5 -> "५", 2083 -> "२०८३".
local function to_devanagari(n)
	local s = tostring(n)
	local out = {}
	for i = 1, #s do
		local d = tonumber(s:sub(i, i))
		table.insert(out, if d then DEV_DIGITS[d + 1] else s:sub(i, i))
	end
	return table.concat(out)
end

local function render()
	local now = os.date("*t")
	local bs_year, bs_month, bs_day = dates.ad_to_bs(now.year, now.month, now.day)
	if bs_year == nil then
		-- Outside the table (before BS 2000 or after BS 2090): fall back to
		-- the English date so the bar never shows a wrong Nepali one.
		barWidget.setGlyph("calendar")
		barWidget.setText(now.day .. " " .. MONTHS_EN[now.month] .. " " .. now.year)
		barWidget.setTooltip("Nepali date table covers BS 2000-2090")
		return
	end
	local bs_text = to_devanagari(bs_day) .. " " .. MONTHS_NEPALI[bs_month] .. " " .. to_devanagari(bs_year)
	local en_text = WEEKDAYS[now.wday] .. ", " .. now.day .. " " .. MONTHS_EN[now.month] .. " " .. now.year
	local bs_latin = bs_day .. " " .. MONTHS_LATIN[bs_month] .. " " .. bs_year
	-- "script" is the widget setting (plugin.toml): "english" (default) shows
	-- the date in Latin letters, "nepali" in Devanagari. Read it on every
	-- render so a settings change applies on the next tick. If the host has
	-- no such setting, fall back to English so the bar never goes blank.
	local getConfig = noctalia.getConfig
	local script = (getConfig and getConfig("script")) or "english"
	barWidget.setGlyph("calendar")
	if script == "nepali" then
		barWidget.setText(bs_text)
		barWidget.setTooltip(en_text .. " · " .. bs_latin)
	else
		barWidget.setText(bs_latin)
		barWidget.setTooltip(en_text .. " · " .. bs_text)
	end
end

-- The date only changes at midnight; re-check once a minute.
noctalia.setUpdateInterval(60 * 1000)
render()

function update()
	noctalia.setUpdateInterval(60 * 1000)
	render()
end

function onClick()
	noctalia.togglePanel("lowkeybuilds/bridge:calendar")
end
