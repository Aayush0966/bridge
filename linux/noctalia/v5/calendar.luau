--!nonstrict
-- One selected civil day drives the month grid, artwork, agenda and editor.
local dates = require("./sambat-dates.luau")
local names = require("./names.luau")
local events = require("./events.luau")
local festivals = require("./festivals.luau")
local moon = require("./tithi.luau")

local weekdays = { "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat" }
local weekdaysNe = { "आइत", "सोम", "मंगल", "बुध", "बिही", "शुक्र", "शनि" }
-- Warm seasonal accents in the apricot/champagne family, on the shared
-- Bridge espresso ground. No green, red or blue primary anywhere.
local accents = {
	BS = {
		{ "#9a5b3c", "#e9bfa8" }, { "#8a6420", "#f0d0a8" }, { "#a05a44", "#e3b7a0" },
		{ "#7a5a1e", "#efd9b4" }, { "#96503e", "#e8c4b8" }, { "#8f6134", "#f2d7c4" },
		{ "#9c5f45", "#e6bfae" }, { "#86602a", "#eed3a6" }, { "#a2613f", "#e0b49c" },
		{ "#7c5a24", "#f4dcc0" }, { "#98544a", "#eab9b0" }, { "#8a5a30", "#ecc9a2" },
	},
	AD = {
		{ "#9a5b3c", "#e9bfa8" }, { "#8a6420", "#f0d0a8" }, { "#a05a44", "#e3b7a0" },
		{ "#7a5a1e", "#efd9b4" }, { "#96503e", "#e8c4b8" }, { "#8f6134", "#f2d7c4" },
		{ "#9c5f45", "#e6bfae" }, { "#86602a", "#eed3a6" }, { "#a2613f", "#e0b49c" },
		{ "#7c5a24", "#f4dcc0" }, { "#98544a", "#eab9b0" }, { "#8a5a30", "#ecc9a2" },
	},
}
local categoryColors = {
	personal = "#58aac3", work = "#eb9b58", family = "#69ba94",
	birthday = "#e88092", study = "#8199e4",
}

local ne, mode, theme, prefs
local today, selected, pickYear, draft
local errorText, confirmDelete, readable, editorKey, timeKey, eventDay
local colors, render
local tree, moving, elapsed, direction
local motionTime = 180

local function tr(en, np) return if ne then np else en end
local function num(n) return names.number(n, ne) end
local function other() return if mode == "BS" then "AD" else "BS" end

local function dateText(day, system)
	return names.date(system, ne, dates.from_day(day, system)) .. " " .. system
end

local function currentDay()
	local now = os.date("*t")
	return dates.day_number(now.year, now.month, now.day)
end

local function palette(m)
	local dark = theme == "dark" or (theme == "auto" and noctalia.isDarkMode())
	local accent = accents[mode][m][if dark then 2 else 1]
	if dark then
		return { base = "#241b1e", layer = "#32262b", ink = "#f7ede6", muted = "#c4afa8",
			line = "#4e3d44", accent = accent, contrast = "#241b1e", dark = true }
	end
	return { base = "#f7efe8", layer = "#fff9f3", ink = "#33241f", muted = "#7a655c",
		line = "#e0cdbb", accent = accent, contrast = "#fff9f3", dark = false }
end

local function remember()
	if prefs then noctalia.writeFile(prefs, mode .. ":" .. theme) end
end

local function label(text, size, color, weight, limit)
	return ui.label({ text = text, fontSize = size, color = color or colors.ink,
		fontWeight = weight or "normal", maxLines = 1, maxWidth = limit })
end

local function glyph(name, color, size)
	return ui.glyph({ name = name, size = size or 17, color = color or colors.ink })
end

local function space() return ui.spacer({ flexGrow = 1 }) end
local function dot(color, size)
	return ui.box({ width = size, height = size, radius = size / 2, fill = color })
end

-- Chip, icon button or primary action. Explicit colors let both themes work
-- independently of the shell palette.
local function action(key, icon, text, click, style, tip)
	local primary = style == "primary"
	local ink = if primary then colors.contrast else colors.ink
	local fill = if primary then colors.accent elseif style == "soft" then colors.layer else "#00000000"
	if style == "danger" then ink = if colors.dark then "#ff9e96" else "#a22d2b" end
	local parts = {}
	if icon then table.insert(parts, glyph(icon, ink)) end
	if text then table.insert(parts, label(text, 13, ink, "medium")) end
	return ui.row({
		key = key, height = if primary then 36 else 32, width = if not text then 32 else nil,
		paddingH = if text then 12 else 0, align = "center", justify = "center", gap = 6,
		fill = fill, radius = 16, onClick = click, tooltip = tip,
	}, parts)
end

-- Only animate on transitions. Reuse the tree, including input keys, rather
-- than rebuilding the dates or touching the disk on each compositor frame.
local function paint()
	local remaining = (1 - elapsed / motionTime) ^ 3
	moving.props.opacity = 1 - remaining * 0.45
	moving.props.translateX = direction * 18 * remaining
	moving.props.translateY = if direction == 0 then 9 * remaining else 0
	panel.render(tree)
end

function onFrameTick(delta)
	if not moving then return end
	elapsed = math.min(motionTime, elapsed + (tonumber(delta) or 16))
	paint()
	if elapsed >= motionTime then
		panel.setNeedsFrameTick(false)
		moving = nil
	end
end

local function choose(day, dir)
	if not day then return end
	selected, pickYear = day, nil
	render(dir)
end

local function changeMode(system)
	if system == mode then return end
	mode, pickYear = system, nil
	remember()
	render(0)
end

local function topBar(year, month)
	local title = names.month(mode, month, ne) .. " " .. num(year)
	local chooseMonth = ui.row({
		key = "jump", align = "center", gap = 6, height = 36, onClick = function()
			pickYear = if pickYear then nil else year
			render(0)
		end, tooltip = tr("Choose month and year", "महिना र वर्ष छान्नुहोस्"),
	}, { label(title, 20, colors.ink, "bold"), glyph(if pickYear then "chevron-up" else "chevron-down", colors.muted, 16) })
	local switches = {}
	for _, system in { "BS", "AD" } do
		local active = mode == system
		table.insert(switches, ui.row({
			key = system, width = 44, height = 28, radius = 14, align = "center", justify = "center",
			fill = if active then colors.accent else "#00000000",
			onClick = function() changeMode(system) end,
		}, { label(system, 12, if active then colors.contrast else colors.muted, "bold") }))
	end
	local nextTheme = ({ auto = "dark", dark = "light", light = "auto" })[theme]
	local themes = { auto = tr("System", "प्रणाली"), dark = tr("Dark", "गाढा"), light = tr("Light", "उज्यालो") }
	local icon = ({ auto = "device-desktop", dark = "moon", light = "sun" })[theme]
	return ui.row({ key = "top", align = "center", gap = 9 }, {
		chooseMonth, space(),
		ui.row({ padding = 3, radius = 17, fill = colors.layer }, switches),
		action("theme", icon, nil, function()
			theme = nextTheme
			remember()
			render(0)
		end, "soft", themes[theme] .. " → " .. themes[nextTheme]),
		action("close", "x", nil, panel.close, nil, tr("Close", "बन्द गर्नुहोस्")),
	})
end

local function panorama(month)
	local slug = names.month(mode, month, false):lower()
	return ui.image({ key = "landscape", path = "months/" .. slug .. ".webp",
		width = 456, height = 56, radius = 16, fit = "cover" })
end

local function rangeText(first, last)
	local system = other()
	local y, m = dates.from_day(math.max(first, dates.first_day), system)
	local y2, m2 = dates.from_day(math.min(last, dates.last_day), system)
	local text = names.month(system, m, ne)
	if y ~= y2 then text ..= " " .. num(y) end
	if m ~= m2 then text ..= " – " .. names.month(system, m2, ne) end
	return text .. " " .. num(y2) .. " " .. system
end

local function arrow(dir, jump)
	local icon = if dir == -1 then "chevron-left" else "chevron-right"
	local tip = if dir == -1 then tr("Previous", "अघिल्लो") else tr("Next", "अर्को")
	local target
	if jump then
		local year = pickYear + dir
		target = if year >= dates.from_day(dates.first_day, mode) and year <= dates.from_day(dates.last_day, mode) then year else nil
	else
		target = dates.shift(selected, dir, mode)
	end
	if not target then return ui.box({ width = 32, height = 32, fill = "#00000000" }) end
	return action(icon, icon, nil, function()
		if jump then
			pickYear += dir
			render(dir)
		else
			choose(target, dir)
		end
	end, "soft", tip)
end

local function monthPicker(year, month)
	local items = {
		ui.row({ align = "center", gap = 10 }, {
			arrow(-1, true), space(), label(num(pickYear), 20, colors.ink, "bold"), space(), arrow(1, true),
		}),
	}
	for r = 0, 3 do
		local cells = {}
		for c = 1, 3 do
			local m = r * 3 + c
			local available = dates.month_range(pickYear, m, mode)
			local active = year == pickYear and month == m
			local offset = (pickYear - year) * 12 + m - month
			table.insert(cells, ui.column({
				key = "month-" .. m, width = 144, gap = 4, padding = 5, radius = 12, align = "center",
				fill = if active then colors.accent else colors.layer, opacity = if available then 1 else 0.35,
				onClick = if available then function() choose(dates.shift(selected, offset, mode), 0) end else nil,
			}, {
				ui.image({ path = "months/" .. names.month(mode, m, false):lower() .. ".webp",
					width = 134, height = 42, fit = "cover", radius = 9 }),
				label(names.month(mode, m, ne), 14, if active then colors.contrast else colors.ink, "medium"),
			}))
		end
		table.insert(items, ui.row({ gap = 9, justify = "center" }, cells))
	end
	table.insert(items, action("today", "calendar", tr("Today", "आज"), function() choose(today, 0) end, "soft"))
	return ui.column({ key = "picker", gap = 14, justify = "center", flexGrow = 1 }, items)
end

local function dayCell(day, inMonth, saturday, marked, height)
	local props = { key = "day-" .. day, width = 62, height = height, radius = 12,
		align = "center", justify = "center", gap = 2, fill = "#00000000" }
	if day < dates.first_day or day > dates.last_day then return ui.column(props, {}) end
	local _, _, primary = dates.from_day(day, mode)
	local _, _, secondary = dates.from_day(day, other())
	local active = day == selected
	local festival = #festivals.festivals_on(dates.from_day(day, "BS")) > 0
	local ink = if active then colors.contrast elseif saturday or festival then colors.accent else colors.ink
	local muted = if active then colors.contrast else colors.muted
	if active then
		props.fill = colors.accent
	elseif day == today then
		props.border, props.borderWidth, props.fill = colors.accent, 1.5, colors.layer
	end
	props.opacity = if inMonth then 1 else 0.42
	local fill = props.fill
	props.onHover = function(inside)
		if not tree or active then return end
		props.fill = if inside == "true" then colors.layer else fill
		props.scale = if inside == "true" then 1.04 else 1
		panel.render(tree)
	end
	props.onClick = function() choose(day, if inMonth then nil elseif day < selected then -1 else 1) end
	props.tooltip = dateText(day, mode) .. "  ·  " .. dateText(day, other())
	local marks = {}
	if marked then table.insert(marks, dot(if active then colors.contrast else categoryColors[marked], 5)) end
	if festival then table.insert(marks, dot(if active then colors.contrast else colors.accent, 5)) end
	return ui.column(props, {
		ui.row({ align = "center", gap = 5 }, {
			label(num(primary), 16, ink, if active or day == today then "bold" else "medium"),
			label(num(secondary), 11, muted),
		}),
		ui.row({ height = 5, gap = 3, justify = "center" }, marks),
	})
end

local function grid(first, last)
	local rows, titles = {}, {}
	for i, name in (if ne then weekdaysNe else weekdays) do
		table.insert(titles, ui.row({ width = 62, justify = "center", align = "center" },
			{ label(name, 12, if i == 7 then colors.accent else colors.muted, "medium") }))
	end
	table.insert(rows, ui.row({ height = 22, gap = 2, justify = "center" }, titles))
	local start = first - (first + 4) % 7
	local markers = events.markers()
	local weeks = math.max(5, math.ceil((last - start + 1) / 7))
	local height = if weeks == 5 then 38 else 32
	for week = 0, weeks - 1 do
		local cells = {}
		for col = 0, 6 do
			local day = start + 7 * week + col
			table.insert(cells, dayCell(day, day >= first and day <= last, col == 6, markers[dates.iso(day)], height))
		end
		table.insert(rows, ui.row({ gap = 2, justify = "center" }, cells))
	end
	return ui.column({ key = "grid", gap = 2 }, rows)
end

local function edit(event)
	draft = if event then table.clone(event) else {
		date = dates.iso(selected), title = "", time = "", category = "personal", notes = "",
	}
	editorKey += 1
	timeKey, eventDay = 0, selected
	errorText, confirmDelete = nil, false
	render(1)
end

local function agenda()
	local lunar = moon.sunriseTithi(dates.iso(selected))
	local lunarText = moon.tithiName(lunar.t, lunar.waning, ne)
	local items = {}
	for _, event in events.on_date(dates.iso(selected)) do
		local cat = events.CATEGORIES[event.category]
		local time = if event.time == "" then tr("All day", "दिनभर") else num(event.time)
		table.insert(items, ui.row({
			key = "event-" .. event.id, align = "center", height = 38, gap = 10,
			paddingH = 10, radius = 10, fill = colors.layer,
			onClick = function() edit(event) end, tooltip = tr("Edit event", "सम्पादन गर्नुहोस्"),
		}, {
			dot(categoryColors[event.category], 8), label(time, 12, colors.muted),
			label(event.title, 14, colors.ink, "medium", 222), space(),
			label(tr(cat.en, cat.ne), 12, colors.muted), glyph("chevron-right", colors.muted, 14),
		}))
	end
	for _, f in festivals.festivals_on(dates.from_day(selected, "BS")) do
		table.insert(items, ui.column({ gap = 4, padding = 10, radius = 10, fill = colors.layer }, {
			label(tr(f.en, f.ne), 14, colors.accent, "bold"),
			ui.label({ text = tr(f.text, f.textNe), fontSize = 13, maxWidth = 414, maxLines = 6, color = colors.ink }),
		}))
	end
	if not readable then
		table.insert(items, label(tr("Events unavailable. Check events.json.", "कार्यक्रम पढ्न सकिएन। events.json हेर्नुहोस्।"), 13, colors.muted))
	elseif #items == 0 then
		table.insert(items, ui.row({ key = "empty", height = 36, align = "center", gap = 8 }, {
			glyph("calendar-event", colors.muted), label(tr("No events planned", "कुनै कार्यक्रम छैन"), 13, colors.muted),
		}))
	end
	local title = dateText(selected, mode) .. "  ·  " .. dateText(selected, other())
	local dayName = (if ne then weekdaysNe else weekdays)[(selected + 4) % 7 + 1]
	local head = {
		ui.column({ gap = 3 }, {
			label(title, 14, colors.ink, "bold", 336),
			ui.row({ gap = 6, align = "center" }, {
				glyph(if lunar.t == 15 then "circle" else "moon", colors.accent, 15),
				label(dayName .. "  ·  " .. lunarText, 13, colors.muted),
			}),
		}),
		space(),
	}
	if readable then
		table.insert(head, action("add", "plus", tr("Add event", "कार्यक्रम थप्नुहोस्"), function() edit(nil) end, "primary"))
	end
	return ui.column({ key = "agenda", gap = 8, flexGrow = 1 }, {
		ui.box({ height = 1, fill = colors.line }),
		ui.row({ align = "center", gap = 6 }, head),
		ui.scroll({ key = "list-" .. selected, flexGrow = 1 }, { ui.column({ gap = 5 }, items) }),
	})
end

local function cancel()
	draft, errorText, confirmDelete = nil, nil, false
	render(-1)
end

local function trim(value)
	return (value:gsub("^%s+", ""):gsub("%s+$", ""))
end

local function failedWrite()
	errorText = tr("Could not save. Check storage or reopen to refresh.", "सेभ भएन। भण्डारण जाँच्नुहोस् वा फेरि खोल्नुहोस्।")
	render()
end

local function save()
	local event = table.clone(draft)
	event.date = dates.iso(eventDay)
	event.title, event.time = trim(event.title), trim(event.time)
	if event.time:match("^%d:%d%d$") then event.time = "0" .. event.time end
	if event.title == "" then
		errorText = tr("Give your event a title.", "कार्यक्रमको शीर्षक लेख्नुहोस्।")
	elseif not events.valid_time(event.time) then
		errorText = tr("Enter a time like 09:30 or choose All day.", "समय 09:30 जस्तै लेख्नुहोस् वा दिनभर छान्नुहोस्।")
	elseif not events.put(event) then
		return failedWrite()
	else
		selected = eventDay
		return cancel()
	end
	render()
end

local function field(key, hint, height)
	local identity = key .. "-" .. editorKey
	if key == "time" then identity ..= "-" .. timeKey end
	local input = ui.input({
		key = identity, value = draft[key], placeholder = hint,
		height = height, fontSize = if key == "title" then 16 else 14,
		multiline = key == "notes", focus = key == "title", frameVisible = false,
		onChange = function(value)
			local refresh = confirmDelete or errorText or key == "time"
			draft[key], confirmDelete, errorText = value, false, nil
			if refresh then render() end
		end,
		onSubmit = function() save() end,
	})
	-- The host owns the input ink and caret. Match its surface even when the
	-- user has selected a different mode for this panel.
	return ui.column({ paddingH = 10, paddingV = 3, fill = "surface", radius = 12,
		border = colors.line, borderWidth = 1, flexGrow = if key == "time" then 1 else 0 }, { input })
end

local function editor()
	local _, month = dates.from_day(eventDay, mode)
	local function moveDay(dir)
		local nextDay = eventDay + dir
		if nextDay < dates.first_day or nextDay > dates.last_day then return end
		eventDay, confirmDelete = nextDay, false
		render()
	end
	local categories = {}
	for _, id in events.CATEGORY_ORDER do
		local cat = events.CATEGORIES[id]
		local active = id == draft.category
		table.insert(categories, ui.row({
			key = id, height = 36, gap = 6, radius = 13, flexGrow = 1, justify = "center", align = "center",
			fill = if active then colors.accent else colors.layer,
			onClick = function() draft.category, confirmDelete = id, false; render() end,
		}, {
			if active then glyph("check", colors.contrast, 14) else dot(categoryColors[id], 7),
			label(tr(cat.en, cat.ne), 12, if active then colors.contrast else colors.ink, "medium"),
		}))
	end
	local function setTime(value)
		draft.time, confirmDelete, errorText = value, false, nil
		timeKey += 1
		render()
	end
	local time = { field("time", "HH:MM", 34) }
	for _, value in { "", "09:00", "13:00", "18:00" } do
		local text = if value == "" then tr("All day", "दिनभर") else value
		table.insert(time, action("time-" .. value, nil, text, function() setTime(value) end,
			if draft.time == value then "primary" else "soft"))
	end
	local footer = {}
	if draft.id then
		table.insert(footer, action("delete", "trash", if confirmDelete then tr("Confirm delete", "हटाउनुहोस्") else tr("Delete", "हटाउने"), function()
			if not confirmDelete then
				confirmDelete = true
				render()
			elseif events.delete(draft.id) then
				cancel()
			else
				failedWrite()
			end
		end, "danger"))
	end
	table.insert(footer, space())
	table.insert(footer, action("cancel", nil, tr("Cancel", "रद्द"), cancel, "soft"))
	table.insert(footer, action("save", "check", tr("Save event", "सेभ गर्नुहोस्"), save, "primary"))
	return ui.column({ key = "editor", flexGrow = 1, gap = 10 }, {
		ui.row({ gap = 10, align = "center" }, {
			action("back", "arrow-left", nil, cancel, "soft", tr("Back", "फर्कनुहोस्")),
			label(if draft.id then tr("Edit event", "सम्पादन गर्नुहोस्") else tr("New event", "नयाँ कार्यक्रम"), 21, colors.ink, "bold"),
		}),
		panorama(month),
		ui.row({ gap = 8, align = "center" }, {
			glyph("calendar", colors.accent),
			label(dateText(eventDay, mode) .. "  ·  " .. dateText(eventDay, other()), 15, colors.ink, "medium", 312),
			space(),
			action("earlier", "chevron-left", nil, function() moveDay(-1) end, "soft", tr("Previous day", "अघिल्लो दिन")),
			action("later", "chevron-right", nil, function() moveDay(1) end, "soft", tr("Next day", "अर्को दिन")),
		}),
		field("title", tr("Event title", "कार्यक्रमको शीर्षक"), 40),
		ui.column({ gap = 7 }, {
			label(tr("Category", "प्रकार"), 13, colors.muted, "medium"),
			ui.row({ gap = 6 }, categories),
		}),
		ui.column({ gap = 7 }, {
			label(tr("Time  ·  Leave blank for all day", "समय  ·  दिनभरका लागि खाली छोड्नुहोस्"), 13, colors.muted, "medium"),
			ui.row({ gap = 6, align = "center" }, time),
		}),
		field("notes", tr("Notes (optional)", "टिप्पणी (ऐच्छिक)"), 80),
		if errorText then label(errorText, 13, if colors.dark then "#ffae99" else "#9e3627", "medium")
			else label(tr("Enter saves   ·   Ctrl + Enter from notes", "सेभ गर्न Enter   ·   टिप्पणीबाट Ctrl + Enter"), 12, colors.muted),
		space(),
		ui.row({ key = "actions", align = "center", gap = 8 }, footer),
	})
end

local function calendar(year, month)
	local first, last = dates.month_range(year, month, mode)
	return ui.column({ key = "calendar", gap = 6, flexGrow = 1 }, {
		panorama(month),
		ui.row({ gap = 6, align = "center" }, {
			label(rangeText(first, last), 14, colors.muted, "medium", 292), space(),
			arrow(-1, false),
			action("today", nil, tr("Today", "आज"), function() choose(today, 0) end, "soft"),
			arrow(1, false),
		}),
		grid(first, last),
		agenda(),
	})
end

render = function(dir)
	local year, month = dates.from_day(selected, mode)
	colors = palette(month)
	local children = {}
	if draft then
		table.insert(children, editor())
	else
		table.insert(children, topBar(year, month))
		table.insert(children, if pickYear then monthPicker(year, month) else calendar(year, month))
	end
	tree = ui.column({ padding = 12, gap = 8, fill = colors.base, radius = 20, clip = true, flexGrow = 1 }, children)
	if dir ~= nil then
		moving, direction, elapsed = children[#children], dir, 0
		panel.setNeedsFrameTick(true)
		paint()
	else
		if moving then panel.setNeedsFrameTick(false); moving = nil end
		panel.render(tree)
	end
end

function onOpen()
	ne = noctalia.getConfig("script") == "nepali"
	local dir = noctalia.pluginDataDir()
	prefs = dir and dir .. "/sambat-view"
	local saved = (prefs and noctalia.readFile(prefs)) or ""
	mode = if saved:sub(1, 3) == "BS:" then "BS" else "AD"
	theme = saved:match(":(%a+)$")
	if theme ~= "dark" and theme ~= "light" then theme = "auto" end
	today = currentDay()
	selected = math.clamp(today, dates.first_day, dates.last_day)
	pickYear, draft, editorKey = nil, nil, 0
	readable = events.load()
	render(0)
end

function onClose()
	panel.setNeedsFrameTick(false)
	tree, moving, draft = nil, nil, nil
end
