--!nonstrict
-- Personal events for the Sambat calendar panel, file-backed.
-- Stored as a JSON array in <pluginDataDir>/events.json.
-- Record shape (same as the Sambat site's personal.js):
--   { id, date ("YYYY-MM-DD" AD), title, category, time ("" or "HH:MM"), notes }
-- load() never crashes: a missing file, corrupt file, bad JSON or any
-- invalid record yields an empty list.

local dates = require("./sambat-dates.luau")

local CATEGORIES = {
	personal = { en = "Personal", ne = "व्यक्तिगत" },
	work = { en = "Work", ne = "काम" },
	family = { en = "Family", ne = "परिवार" },
	birthday = { en = "Birthday", ne = "जन्मदिन" },
	study = { en = "Study", ne = "पढाइ" },
}
local CATEGORY_ORDER = { "personal", "work", "family", "birthday", "study" }

local EVENTS_FILE = "/events.json"

local events = {}

local function data_path()
	local dir = noctalia.pluginDataDir()
	if dir == nil then return nil end
	return dir .. EVENTS_FILE
end

local function is_leap_year(y)
	return (y % 4 == 0 and y % 100 ~= 0) or y % 400 == 0
end

local DAYS_IN_MONTH = { 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31 }

-- True when s is "YYYY-MM-DD" and a real date inside the BS table.
local function valid_date(s)
	if type(s) ~= "string" then return false end
	local y, m, d = s:match("^(%d%d%d%d)%-(%d%d)%-(%d%d)$")
	if y == nil then return false end
	y, m, d = tonumber(y), tonumber(m), tonumber(d)
	if m < 1 or m > 12 then return false end
	local dim = DAYS_IN_MONTH[m]
	if m == 2 and is_leap_year(y) then dim = 29 end
	if d < 1 or d > dim then return false end
	-- Inside the BS table (BS 2000-2090)?
	local by, _, _ = dates.ad_to_bs(y, m, d)
	return by ~= nil
end

local function valid_time(s)
	if type(s) ~= "string" then return false end
	if s == "" then return true end
	-- Luau patterns have no alternation, so check the ranges numerically.
	local h, mi = s:match("^(%d%d):(%d%d)$")
	if h == nil then return false end
	h, mi = tonumber(h), tonumber(mi)
	return h <= 23 and mi <= 59
end

local function valid_record(e)
	if type(e) ~= "table" then return false end
	if type(e.id) ~= "number" then return false end
	if e.id ~= math.floor(e.id) then return false end
	if math.abs(e.id) >= 9007199254740992 then return false end
	if not valid_date(e.date) then return false end
	if type(e.title) ~= "string" then return false end
	if type(e.notes) ~= "string" then return false end
	if not valid_time(e.time) then return false end
	if CATEGORIES[e.category] == nil then return false end
	return true
end

local function sort_events(list)
	table.sort(list, function(a, b)
		if a.date ~= b.date then return a.date < b.date end
		if a.time ~= b.time then return a.time < b.time end
		return a.id < b.id
	end)
end

-- Read the file into the in-memory list. Missing file, bad JSON or any
-- invalid record -> empty list, never an error.
local function load()
	events = {}
	local path = data_path()
	if path == nil then return events end
	local raw = noctalia.readFile(path)
	if raw == nil then return events end
	local ok, decoded = pcall(noctalia.json.decode, raw)
	if not ok or type(decoded) ~= "table" then
		events = {}
		return events
	end
	for _, e in decoded do
		if not valid_record(e) then
			events = {}
			return events
		end
	end
	for _, e in decoded do
		table.insert(events, {
			id = e.id,
			date = e.date,
			title = e.title,
			category = e.category,
			time = e.time,
			notes = e.notes,
		})
	end
	sort_events(events)
	return events
end

local function save()
	local path = data_path()
	if path == nil then return false end
	local ok, encoded = pcall(noctalia.json.encode, events)
	if not ok or encoded == nil then return false end
	return noctalia.writeFile(path, encoded) == true
end

-- Add an event (without id). Returns the new id, or nil when invalid.
local function add(event)
	if type(event) ~= "table" then return nil end
	local candidate = {
		id = 1,
		date = event.date,
		title = event.title,
		category = event.category,
		time = event.time,
		notes = event.notes,
	}
	if not valid_record(candidate) then return nil end
	local max_id = 0
	for _, e in events do
		if e.id > max_id then max_id = e.id end
	end
	candidate.id = max_id + 1
	table.insert(events, candidate)
	sort_events(events)
	save()
	return candidate.id
end

-- Delete by id. Returns true when something was removed.
local function delete(id)
	for i, e in events do
		if e.id == id then
			table.remove(events, i)
			save()
			return true
		end
	end
	return false
end

-- Events for one ISO date, sorted by time then id.
local function on_date(iso)
	local out = {}
	for _, e in events do
		if e.date == iso then table.insert(out, e) end
	end
	table.sort(out, function(a, b)
		if a.time ~= b.time then return a.time < b.time end
		return a.id < b.id
	end)
	return out
end

return {
	CATEGORIES = CATEGORIES,
	CATEGORY_ORDER = CATEGORY_ORDER,
	load = load,
	save = save,
	add = add,
	delete = delete,
	on_date = on_date,
}
