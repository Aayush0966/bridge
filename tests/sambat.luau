local dates = require("./sambat-dates.luau")
local events = require("./events.luau")
local names = require("./names.luau")
local function bs(iso, year, month, day)
	local ad = dates.day_number(dates.bs_to_ad(year, month, day))
	assert(dates.iso(ad) == iso, dates.iso(ad))
end
bs("1943-04-14", 2000, 1, 1)
bs("2026-04-14", 2083, 1, 1)
bs("2026-12-29", 2083, 9, 14)
for day = dates.first_day, dates.last_day do
	assert(dates.day_number(dates.bs_to_ad(dates.from_day(day, "BS"))) == day)
	for _, mode in { "AD", "BS" } do
		local y, m = dates.from_day(day, mode)
		local start, finish = dates.month_range(y, m, mode)
		assert(start <= day and finish >= day)
		assert(dates.shift(day, 0, mode) == day)
		assert(finish - start + 1 + (start + 4) % 7 <= 42)
	end
end
for _, mode in { "AD", "BS" } do
	assert(dates.shift(dates.first_day, -1, mode) == nil)
	assert(dates.shift(dates.last_day, 1, mode) == nil)
end
assert(dates.iso(dates.shift(dates.day_number(2024, 1, 31), 1, "AD")) == "2024-02-29")
assert(dates.iso(dates.shift(dates.day_number(2024, 2, 29), 12, "AD")) == "2025-02-28")
assert(names.number(2083, true) == "२०८३")
print("Both calendars round-trip", dates.last_day - dates.first_day + 1, "days")

local files, records, sequence = {}, {}, 0
local failWrite, failRename, frames, root, script = false, false, false, nil, "english"
noctalia = {
	pluginDataDir = function() return "/test" end,
	getConfig = function() return script end,
	isDarkMode = function() return false end,
	readFile = function(path) return files[path] end,
	fileExists = function(path) return files[path] ~= nil end,
	writeFile = function(path, contents)
		if failWrite then return false end
		files[path] = contents
		return true
	end,
	removeFile = function(path) files[path] = nil end,
	renameFile = function(from, to)
		if failRename then return false end
		files[to], files[from] = files[from], nil
		return true
	end,
	json = {
		encode = function(list)
			sequence += 1
			local id = "[" .. sequence .. "]"
			records[id] = table.clone(list)
			return id
		end,
		decode = function(id)
			if id == "[]" then return {} end
			return assert(records[id])
		end,
	},
}
ui = {}
for _, name in { "row", "column", "scroll", "box", "label", "image", "glyph", "spacer", "input" } do
	ui[name] = function(props, children)
		return { type = name, props = props, children = children or {} }
	end
end
panel = {
	render = function(view) root = view end,
	close = function() onClose() end,
	setNeedsFrameTick = function(enabled) frames = enabled end,
}
local function find(node, key)
	if node.props.key == key then return node end
	for _, child in node.children do
		local hit = find(child, key)
		if hit then return hit end
	end
end
local function get(key) return assert(find(root, key), "Missing " .. key).props end
local function click(key) get(key).onClick() end

onOpen()
assert(frames)
onFrameTick("90")
assert(frames)
onFrameTick("92")
assert(not frames)
assert(get("landscape").path == "months/poush.webp")
local selectedKey = "day-" .. dates.day_number(2026, 12, 29)
local function selected() return get(selectedKey).fill ~= "#00000000" end
assert(selected())
click("AD")
assert(selected() and get("landscape").path == "months/december.webp")
click("chevron-right")
assert(get("landscape").path == "months/january.webp")
click("jump")
click("chevron-left")
click("month-2")
assert(get("landscape").path == "months/february.webp")
click("today")
assert(selected())
click("theme")
local dark = root.props.fill
click("theme")
assert(dark ~= root.props.fill)
click("add")
click("save")
assert(get("title-1").focus)
get("title-1").onChange("  Coffee  ")
click("work")
click("later")
click("cancel")
assert(selected())
click("add")
get("title-2").onChange("  Coffee  ")
click("work")
get("time-2-0").onChange("25:05")
click("save")
assert(not files["/test/events.json"])
get("time-2-0").onChange("9:05")
get("notes-2").onChange("Meet at the lake")
failWrite = true
click("save")
assert(#events.on_date("2026-12-29") == 0)
failWrite = false
click("save")
click("BS")
assert(selected())
click("event-1")
assert(get("title-3").value == "Coffee" and get("time-3-0").value == "09:05")
assert(get("notes-3").value == "Meet at the lake")
get("title-3").onChange("Tea")
click("time-18:00")
assert(get("time-3-1").value == "18:00")
click("later")
click("save")
assert(#events.on_date("2026-12-29") == 0 and #events.on_date("2026-12-30") == 1)
click("event-1")
click("earlier")
click("save")
onClose()
script = "nepali"
onOpen()
assert(get("landscape").path == "months/poush.webp")
local saved = events.on_date("2026-12-29")
assert(#saved == 1 and saved[1].title == "Tea" and saved[1].category == "work" and saved[1].time == "18:00")
click("add")
get("title-1").onChange("All day")
get("title-1").onSubmit()
assert(events.on_date("2026-12-29")[1].time == "")
click("event-1")
click("delete")
assert(#events.on_date("2026-12-29") == 2)
failRename = true
click("delete")
assert(#events.on_date("2026-12-29") == 2)
failRename = false
click("delete")
assert(#events.on_date("2026-12-29") == 1)
files["/test/events.json"] = "corrupt"
assert(not events.delete(2))
onOpen()
assert(not find(root, "add") and files["/test/events.json"] == "corrupt")
print("Passed navigation, themes, transitions, editor, persistence and failure handling")

local barText, opened, barMode
script = "english"
noctalia.getConfig = function(key) return if key == "calendar" then barMode else script end
noctalia.setUpdateInterval = function(interval) assert(interval == 60000) end
noctalia.togglePanel = function(name) opened = name end
barWidget = {
	setGlyph = function(name) assert(name == "calendar") end,
	setText = function(value) barText = value end,
	setTooltip = function(value) assert(value:find("AD") and value:find("BS")) end,
}
