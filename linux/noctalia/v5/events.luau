--!nonstrict
-- Personal events for the Sambat calendar panel, file-backed.
-- Stored as a JSON array in <pluginDataDir>/events.json.
-- Record shape (same as the Sambat site's personal.js):
--   { id, date ("YYYY-MM-DD" AD), title, category, time ("" or "HH:MM"), notes }
-- A corrupt or unreadable file stays untouched. Publish changes to the
-- in-memory list only after the on-disk replacement succeeds.

local dates = require("./sambat-dates.luau")

local CATEGORIES = {
	personal = { en = "Personal", ne = "व्यक्तिगत" },
	work = { en = "Work", ne = "काम" },
	family = { en = "Family", ne = "परिवार" },
	birthday = { en = "Birthday", ne = "जन्मदिन" },
	study = { en = "Study", ne = "पढाइ" },
}
local CATEGORY_ORDER = { "personal", "work", "family", "birthday", "study" }

local events = {}
local path, original
local writable = false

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
	if type(e.date) ~= "string" then return false end
	local y, m, d = e.date:match("^(%d%d%d%d)%-(%d%d)%-(%d%d)$")
	if not y then return false end
	local day = dates.day_number(tonumber(y), tonumber(m), tonumber(d))
	if day < dates.first_day or day > dates.last_day or dates.iso(day) ~= e.date then return false end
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

local function load()
	events, writable = {}, false
	local dir = noctalia.pluginDataDir()
	if not dir then return false end
	path = dir .. "/events.json"
	original = noctalia.readFile(path)
	if original == nil then
		writable = not noctalia.fileExists(path)
		return writable
	end
	local ok, decoded = pcall(noctalia.json.decode, original)
	if not ok or type(decoded) ~= "table" then return false end
	-- Older versions could encode an empty list as {}.
	if not original:match("^%s*%[") and not original:match("^%s*{%s*}%s*$") then return false end
	local ids = {}
	for i, e in decoded do
		if type(i) ~= "number" or not valid_record(e) or ids[e.id] then return false end
		ids[e.id] = true
	end
	events, writable = decoded, true
	sort_events(events)
	return true
end

local function commit(next_events)
	if not writable or noctalia.readFile(path) ~= original then return false end
	sort_events(next_events)
	local ok, encoded = pcall(noctalia.json.encode, next_events)
	if not ok or not encoded then return false end
	if #next_events == 0 then encoded = "[]" end
	local temp = path .. ".tmp"
	if not noctalia.writeFile(temp, encoded) then return false end
	if not noctalia.renameFile(temp, path) then
		noctalia.removeFile(temp)
		return false
	end
	original, events = encoded, next_events
	return true
end

-- New records have no id. Edits replace the complete record in place.
local function put(event)
	local next_events = table.clone(events)
	local candidate = table.clone(event)
	local index, largest = nil, 0
	for i, e in events do
		largest = math.max(largest, e.id)
		if e.id == event.id then index = i end
	end
	if event.id and not index then return false end
	candidate.id = event.id or largest + 1
	if not valid_record(candidate) or not candidate.title:find("%S") then return false end
	next_events[index or #events + 1] = candidate
	return commit(next_events)
end

local function delete(id)
	for i, e in events do
		if e.id == id then
			local next_events = table.clone(events)
			table.remove(next_events, i)
			return commit(next_events)
		end
	end
	return false
end

local function on_date(iso)
	local out = {}
	for _, e in events do
		if e.date == iso then table.insert(out, e) end
	end
	return out
end

local function markers()
	local byDay = {}
	for _, e in events do byDay[e.date] = byDay[e.date] or e.category end
	return byDay
end

return {
	markers = markers,
	CATEGORIES = CATEGORIES,
	CATEGORY_ORDER = CATEGORY_ORDER,
	load = load,
	valid_time = valid_time,
	put = put,
	delete = delete,
	on_date = on_date,
}
