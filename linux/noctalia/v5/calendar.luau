--!nonstrict
-- Sambat calendar panel ([[panel]] entry "calendar").
-- Month grid (BS, week starts Sunday) + selected-day detail + personal
-- events (add/delete) backed by events.luau. Per-month Bloom palette from
-- sources/js/seasons.js (repo Aayush0966/sambat, main).
--
-- Runtime note: the panel script's VM persists across opens, so ALL state
-- is re-initialised in onOpen(). Style props are restated on every render
-- (the host reverts omitted style props to defaults).

local dates = require("./sambat-dates.luau")
local tithi_mod = require("./tithi.luau")
local festivals_mod = require("./festivals.luau")
local events_mod = require("./events.luau")

-- --- Small helpers ----------------------------------------------------------

local DEV_DIGITS = { "०", "१", "२", "३", "४", "५", "६", "७", "८", "९" }

-- 5 -> "५", 2083 -> "२०८३". (Same helper as sambat.luau, duplicated so
-- this entry does not depend on the widget file.)
local function to_devanagari(n)
	local s = tostring(n)
	local out = {}
	for i = 1, #s do
		local d = tonumber(s:sub(i, i))
		table.insert(out, if d then DEV_DIGITS[d + 1] else s:sub(i, i))
	end
	return table.concat(out)
end

local function trim(s)
	return (s:gsub("^%s*(.-)%s*$", "%1"))
end

-- Days from civil date / civil date from days (Howard Hinnant's algorithm).
-- Duplicated from sambat-dates.luau so cell dates can step day by day.
local function days_from_civil(y, m, d)
	if m <= 2 then y -= 1 end
	local era = math.floor(y / 400)
	local yoe = y - era * 400
	local mp = if m > 2 then m - 3 else m + 9
	local doy = math.floor((153 * mp + 2) / 5) + d - 1
	local doe = yoe * 365 + math.floor(yoe / 4) - math.floor(yoe / 100) + doy
	return era * 146097 + doe - 719468
end

local function civil_from_days(z)
	z += 719468
	local era = math.floor(z / 146097)
	local doe = z - era * 146097
	local yoe = math.floor((doe - math.floor(doe / 1460) + math.floor(doe / 36524) - math.floor(doe / 146096)) / 365)
	local y = yoe + era * 400
	local doy = doe - (365 * yoe + math.floor(yoe / 4) - math.floor(yoe / 100))
	local mp = math.floor((5 * doy + 2) / 153)
	local d = doy - math.floor((153 * mp + 2) / 5) + 1
	local m = if mp < 10 then mp + 3 else mp - 9
	if m <= 2 then y += 1 end
	return y, m, d
end

-- Weekday of an AD date, 0 = Sunday. 1970-01-01 was a Thursday.
local function weekday_of(y, m, d)
	return (days_from_civil(y, m, d) + 4) % 7
end

local function iso_of(y, m, d)
	return string.format("%04d-%02d-%02d", y, m, d)
end

-- Length of a BS month: the largest day that converts back to a real AD date.
local function month_length(y, m)
	for d = 32, 29, -1 do
		local ay, _, _ = dates.bs_to_ad(y, m, d)
		if ay ~= nil then return d end
	end
	return 30
end

-- "HH:MM" (24h) or empty. Luau patterns have no alternation, so the ranges
-- are checked numerically.
local function valid_time(s)
	if s == "" then return true end
	local h, mi = s:match("^(%d%d):(%d%d)$")
	if h == nil then return false end
	h, mi = tonumber(h), tonumber(mi)
	return h <= 23 and mi <= 59
end

-- --- Names ------------------------------------------------------------------

local MONTHS_LATIN = {
	"Baisakh", "Jestha", "Asar", "Shrawan", "Bhadra", "Ashoj",
	"Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra",
}
local MONTHS_NEPALI = {
	"वैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज",
	"कात्तिक", "मंसिर", "पुष", "माघ", "फागुन", "चैत",
}
local MONTHS_EN = {
	"January", "February", "March", "April", "May", "June",
	"July", "August", "September", "October", "November", "December",
}
local WEEKDAYS_EN = {
	"Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
}
local WEEKDAYS_NE = {
	"आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहीबार", "शुक्रबार", "शनिबार",
}
local WEEKDAYS_SHORT_EN = { "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat" }
local WEEKDAYS_SHORT_NE = { "आइत", "सोम", "मंगल", "बुध", "बिही", "शुक्र", "शनि" }

-- --- Palette ----------------------------------------------------------------
-- Per-BS-month [night, light, base, fg, tone, tint] from seasons.js.
-- Card fill = base, text = fg, accent = tone, secondary background = tint.
-- Static Bloom fallback (card #fffaf5, ink #42182a, accent #b62048,
-- muted #845465, contrast white) is used when a month has no entry.
local PALETTE = {
	{ night = "#321c21", light = "#ffc09c", base = "#fff9f3", fg = "#462424", tone = "#a43929", tint = "#f6d9c8" },
	{ night = "#302322", light = "#ffd08a", base = "#fffaf0", fg = "#44301f", tone = "#8d4913", tint = "#f9e1b7" },
	{ night = "#142d25", light = "#d6ed96", base = "#f8fbf0", fg = "#253923", tone = "#426322", tint = "#e2ebc4" },
	{ night = "#0b2429", light = "#a5e6d7", base = "#123339", fg = "#e6faf5", tone = "#8ce3cc", tint = "#20484b" },
	{ night = "#112644", light = "#c5dfff", base = "#f5f9ff", fg = "#203450", tone = "#315b91", tint = "#d6e6fa" },
	{ night = "#0d3046", light = "#ffd482", base = "#f6fbfa", fg = "#15364b", tone = "#11617c", tint = "#cce9eb" },
	{ night = "#15172c", light = "#ffc477", base = "#20233a", fg = "#fff4e1", tone = "#ffc477", tint = "#34334b" },
	{ night = "#162439", light = "#ffc19b", base = "#21334a", fg = "#fff6ef", tone = "#ffb78f", tint = "#34465c" },
	{ night = "#102637", light = "#ffd7a5", base = "#f4f8fc", fg = "#1c354a", tone = "#295879", tint = "#d1e3ee" },
	{ night = "#2a2513", light = "#ffda65", base = "#fffbed", fg = "#403114", tone = "#805100", tint = "#fae7a9" },
	{ night = "#37202b", light = "#ffbfb7", base = "#fff7f7", fg = "#4e2732", tone = "#98394d", tint = "#f5d9dc" },
	{ night = "#30191e", light = "#ffb5a6", base = "#fff8f3", fg = "#482124", tone = "#a32536", tint = "#f8d4cf" },
}
local BLOOM = { night = "#230f18", base = "#fffaf5", fg = "#42182a", tone = "#b62048", tint = "#ffdbdc" }

local function palette_for(bs_month)
	return PALETTE[bs_month] or BLOOM
end

-- Selected-cell text, same rule as the site's btnInk (app.js): when the
-- card base is dark (red channel < 128) the text is the month's night
-- colour, otherwise white. That covers the dark-card months (Shrawan,
-- Kartik, Mangsir), whose light tones would make white text unreadable.
local function selected_text_for(pal)
	local red = tonumber(pal.base:sub(2, 3), 16) or 255
	if red < 128 then return pal.night end
	return "#ffffff"
end

-- --- State (re-initialised in onOpen; the runtime persists across opens) ---

local viewed_year, viewed_month = 2083, 9
local sel_year, sel_month, sel_day = 2083, 9, 14
local today_year, today_month, today_day = 2083, 9, 14
local form_title, form_category, form_time, form_notes = "", "personal", "", ""
local form_gen = 0

-- Tithi is deterministic per date: cache it so repeat renders (select a day,
-- go back to a month) cost nothing. The first render of a month still
-- computes each day once, but the date conversions that used to dominate
-- the render are now prefix-sum lookups, so a render stays well inside
-- Noctalia's 25 ms per-callback budget.
local tithi_cache = {}
local function tithi_for(iso)
	local cached = tithi_cache[iso]
	if cached == nil then
		cached = tithi_mod.sunriseTithi(iso)
		tithi_cache[iso] = cached
	end
	return cached
end

local function get_script()
	local getConfig = noctalia.getConfig
	local script = (getConfig and getConfig("script")) or "english"
	return script
end

local function today_bs()
	local now = os.date("*t")
	local y, m, d = dates.ad_to_bs(now.year, now.month, now.day)
	if y == nil then
		-- Outside the BS table: fall back to 14 Poush 2083 so the panel
		-- still opens on a real month.
		return 2083, 9, 14
	end
	return y, m, d
end

-- --- Navigation -------------------------------------------------------------

local function step_month(dir)
	local y, m = viewed_year, viewed_month + dir
	if m < 1 then
		y, m = y - 1, 12
	elseif m > 12 then
		y, m = y + 1, 1
	end
	if y < dates.first_year or y > dates.last_year then return end
	viewed_year, viewed_month = y, m
end

local function step_year(dir)
	local y = viewed_year + dir
	if y < dates.first_year or y > dates.last_year then return end
	viewed_year = y
end

local function select_day(y, m, d)
	sel_year, sel_month, sel_day = y, m, d
	viewed_year, viewed_month = y, m
	-- The add-event form belongs to the selected day: clear a half-typed
	-- event so it cannot land on the wrong day.
	form_title, form_category, form_time, form_notes = "", "personal", "", ""
	form_gen += 1
end

local function go_today()
	select_day(today_year, today_month, today_day)
end

-- --- Render -----------------------------------------------------------------

local function render()
	local nepali = get_script() == "nepali"
	local pal = palette_for(viewed_month)
	local base, fg, tone, tint = pal.base, pal.fg, pal.tone, pal.tint
	local sel_text = selected_text_for(pal)
	-- Muted text is the foreground colour at a smaller size (no hex math).
	local muted = fg

	local months = if nepali then MONTHS_NEPALI else MONTHS_LATIN
	local weekdays_short = if nepali then WEEKDAYS_SHORT_NE else WEEKDAYS_SHORT_EN

	-- Header row.
	local title_text
	if nepali then
		title_text = months[viewed_month] .. " " .. to_devanagari(viewed_year)
	else
		title_text = months[viewed_month] .. " " .. viewed_year
	end
	local header = ui.row({ gap = 4, padding = 0, align = "center", justify = "start", fill = base }, {
		ui.button({ text = "<<", onClick = function()
			step_year(-1)
			render()
		end }),
		ui.button({ text = "<", onClick = function()
			step_month(-1)
			render()
		end }),
		ui.label({ text = title_text, fontSize = 18, fontWeight = "bold", color = fg, textAlign = "center", flexGrow = 1 }),
		ui.button({ text = ">", onClick = function()
			step_month(1)
			render()
		end }),
		ui.button({ text = ">>", onClick = function()
			step_year(1)
			render()
		end }),
		ui.button({ text = if nepali then "आज" else "Today", onClick = function()
			go_today()
			render()
		end }),
		ui.button({ text = "✕", onClick = function() panel.close() end }),
	})

	-- Weekday header row. Saturday in accent colour, like the site.
	local weekday_cells = {}
	for i = 1, 7 do
		table.insert(weekday_cells, ui.label({
			text = weekdays_short[i],
			fontSize = 12,
			fontWeight = "medium",
			color = if i == 7 then tone else muted,
			textAlign = "center",
			flexGrow = 1,
		}))
	end
	local weekday_row = ui.row({ gap = 4, padding = 0, align = "center", justify = "start", fill = base, key = "weekday-header" }, weekday_cells)

	-- Grid: whole weeks starting Sunday.
	local first_y, first_m, first_d = dates.bs_to_ad(viewed_year, viewed_month, 1)
	local first_days = days_from_civil(first_y, first_m, first_d)
	local leading = weekday_of(first_y, first_m, first_d) -- 0 = Sunday
	local mlen = month_length(viewed_year, viewed_month)
	local total = leading + mlen
	local rows = math.ceil(total / 7)

	-- One day cell. col is 0-6 (Saturday is 6).
	local function build_cell(by, bm, bd, ay, am, ad, iso, col)
		local in_month = bm == viewed_month and by == viewed_year
		local is_today = by == today_year and bm == today_month and bd == today_day
		local is_selected = by == sel_year and bm == sel_month and bd == sel_day
		-- Adjacent-month days are dimmed bare numbers, like the site: no
		-- festival tags, no event stars, no moon discs, so skip that work.
		local day_fests = if in_month then festivals_mod.festivals_on(by, bm, bd) else {}
		local day_events = if in_month then events_mod.on_date(iso) else {}
		local tt = if in_month then tithi_for(iso) else { t = -1, waning = false }

		local day_color = fg
		if is_selected then
			day_color = sel_text
		elseif is_today then
			day_color = tone
		elseif not in_month then
			day_color = muted
		elseif col == 6 then
			day_color = tone
		end
		local cell_fill = if is_selected then tone else base
		local cell_border = if is_today then tone else tint
		local cell_border_width = if is_today then 2 else 1

		local day_text = if nepali then to_devanagari(bd) else tostring(bd)
		local ad_text = if nepali then to_devanagari(ad) else tostring(ad)
		local tag_text = ""
		local tag_color = if is_selected then sel_text else tone
		if #day_fests > 0 then
			tag_text = if nepali then day_fests[1].ne else day_fests[1].en
		elseif #day_events > 0 then
			tag_text = "★ " .. day_events[1].title
		elseif tt.t == 0 then
			tag_text = "●"
		elseif tt.t == 15 then
			tag_text = "○"
		end
		return ui.column({
			fill = cell_fill,
			radius = 10,
			border = cell_border,
			borderWidth = cell_border_width,
			padding = 4,
			gap = 2,
			align = "center",
			justify = "start",
			flexGrow = 1,
			key = "cell-" .. iso,
			onClick = (function(cy, cm, cd)
				return function()
					select_day(cy, cm, cd)
					render()
				end
			end)(by, bm, bd),
		}, {
			ui.label({ text = day_text, fontSize = 16, fontWeight = if is_today or is_selected then "bold" else "regular", color = day_color, textAlign = "center" }),
			ui.label({ text = ad_text, fontSize = 11, color = if is_selected then sel_text else muted, textAlign = "center" }),
			ui.label({ text = tag_text, fontSize = 10, color = tag_color, textAlign = "center", maxLines = 1 }),
		})
	end

	local grid_rows = {}
	for r = 0, rows - 1 do
		local cells = {}
		for c = 0, 6 do
			local offset = r * 7 + c - leading
			local ay, am, ad = civil_from_days(first_days + offset)
			local by, bm, bd = dates.ad_to_bs(ay, am, ad)
			local iso = iso_of(ay, am, ad)
			if by == nil then
				-- Outside the BS table (first/last month edges): an
				-- empty, non-clickable placeholder, like the site's
				-- empty cells before the calendar start.
				table.insert(cells, ui.column({
					fill = base,
					radius = 10,
					border = tint,
					borderWidth = 1,
					padding = 4,
					gap = 2,
					flexGrow = 1,
					key = "cell-empty-" .. iso,
				}, {}))
			else
				table.insert(cells, build_cell(by, bm, bd, ay, am, ad, iso, c))
			end
		end
		table.insert(grid_rows, ui.row({ gap = 4, padding = 0, align = "stretch", justify = "start", fill = base }, cells))
	end

	-- Detail section for the selected day.
	local sel_ay, sel_am, sel_ad = dates.bs_to_ad(sel_year, sel_month, sel_day)
	local sel_iso = iso_of(sel_ay, sel_am, sel_ad)
	local sel_dow = weekday_of(sel_ay, sel_am, sel_ad)
	local sel_tt = tithi_for(sel_iso)
	local sel_fests = festivals_mod.festivals_on(sel_year, sel_month, sel_day)
	local sel_events = events_mod.on_date(sel_iso)

	local bs_line, ad_line
	if nepali then
		bs_line = WEEKDAYS_NE[sel_dow + 1] .. ", " .. to_devanagari(sel_day) .. " " .. MONTHS_NEPALI[sel_month] .. " " .. to_devanagari(sel_year)
		ad_line = to_devanagari(sel_ad) .. " " .. MONTHS_EN[sel_am] .. " " .. to_devanagari(sel_ay)
	else
		bs_line = WEEKDAYS_EN[sel_dow + 1] .. ", " .. sel_day .. " " .. MONTHS_LATIN[sel_month] .. " " .. sel_year
		ad_line = sel_ad .. " " .. MONTHS_EN[sel_am] .. " " .. sel_ay
	end
	-- Aunsi and Purnima stand alone (the site shows just the name); the
	-- waning/waxing half only applies to tithis 1-14.
	local tithi_line = tithi_mod.tithiName(sel_tt.t, sel_tt.waning, nepali)
	if sel_tt.t ~= 0 and sel_tt.t ~= 15 then
		tithi_line = tithi_line .. (if sel_tt.waning then " · waning" else " · waxing")
	end

	local detail_children = {
		ui.label({ text = bs_line, fontSize = 16, fontWeight = "bold", color = fg }),
		ui.label({ text = ad_line, fontSize = 13, color = muted }),
		ui.label({ text = tithi_line, fontSize = 13, color = muted }),
	}
	for _, f in sel_fests do
		table.insert(detail_children, ui.label({ text = if nepali then f.ne else f.en, fontSize = 14, fontWeight = "bold", color = tone }))
		table.insert(detail_children, ui.label({ text = if nepali then f.textNe else f.text, fontSize = 13, color = fg }))
	end
	for _, e in sel_events do
		local cat = events_mod.CATEGORIES[e.category]
		local cat_label = if nepali then cat.ne else cat.en
		local time_text = if e.time == "" then (if nepali then "दिनभर" else "All day") else e.time
		table.insert(detail_children, ui.row({ gap = 8, padding = 0, align = "center", justify = "start", fill = tint }, {
			ui.label({ text = time_text .. " — " .. e.title .. " (" .. cat_label .. ")", fontSize = 13, color = fg, flexGrow = 1 }),
			ui.button({ text = if nepali then "हटाउनुहोस्" else "Delete", onClick = (function(id)
				return function()
					events_mod.delete(id)
					render()
				end
			end)(e.id) }),
		}))
		if e.notes ~= "" then
			table.insert(detail_children, ui.label({ text = e.notes, fontSize = 13, color = muted }))
		end
	end

	-- Add event form.
	local cat_options = {}
	for _, id in events_mod.CATEGORY_ORDER do
		local cat = events_mod.CATEGORIES[id]
		table.insert(cat_options, if nepali then cat.ne else cat.en)
	end
	local cat_index = 1
	for i, id in events_mod.CATEGORY_ORDER do
		if id == form_category then cat_index = i end
	end
	table.insert(detail_children, ui.label({ text = if nepali then "नयाँ कार्यक्रम" else "Add event", fontSize = 14, fontWeight = "bold", color = fg }))
	table.insert(detail_children, ui.input({
		value = form_title,
		placeholder = if nepali then "कार्यक्रमको शीर्षक" else "Event title",
		fontSize = 13,
		key = "form-title-" .. form_gen,
		onChange = function(v) form_title = v end,
	}))
	table.insert(detail_children, ui.select({
		options = cat_options,
		selectedIndex = cat_index,
		onChange = function(v)
			local i = tonumber(v)
			if i ~= nil and events_mod.CATEGORY_ORDER[i] ~= nil then
				form_category = events_mod.CATEGORY_ORDER[i]
			end
		end,
	}))
	table.insert(detail_children, ui.input({
		value = form_time,
		placeholder = "HH:MM (optional)",
		fontSize = 13,
		key = "form-time-" .. form_gen,
		onChange = function(v) form_time = v end,
	}))
	table.insert(detail_children, ui.input({
		value = form_notes,
		placeholder = if nepali then "टिप्पणी" else "Notes",
		fontSize = 13,
		multiline = true,
		key = "form-notes-" .. form_gen,
		onChange = function(v) form_notes = v end,
	}))
	table.insert(detail_children, ui.button({
		text = if nepali then "सेभ गर्नुहोस्" else "Save",
		variant = "primary",
		onClick = function()
			local title = trim(form_title)
			local time = trim(form_time)
			if title == "" then return end
			if not valid_time(time) then return end
			local id = events_mod.add({
				date = sel_iso,
				title = title,
				category = form_category,
				time = time,
				notes = form_notes,
			})
			if id == nil then return end
			form_title, form_time, form_notes = "", "", ""
			form_category = "personal"
			form_gen += 1
			render()
		end,
	}))

	local detail = ui.scroll({ flexGrow = 1, fill = tint, radius = 10, padding = 8, gap = 6 }, {
		ui.column({ gap = 6, padding = 0, align = "start", justify = "start", fill = tint }, detail_children),
	})

	local children = { header, weekday_row }
	for _, row in grid_rows do table.insert(children, row) end
	table.insert(children, detail)
	panel.render(ui.column({ gap = 8, padding = 12, align = "stretch", justify = "start", fill = base }, children))
end

function onOpen(_context)
	today_year, today_month, today_day = today_bs()
	viewed_year, viewed_month = today_year, today_month
	sel_year, sel_month, sel_day = today_year, today_month, today_day
	form_title, form_category, form_time, form_notes = "", "personal", "", ""
	form_gen = 0
	events_mod.load()
	render()
end

function onClose()
	-- Nothing to release; state is re-initialised on the next onOpen.
end
