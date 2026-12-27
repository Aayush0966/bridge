-- Bikram Sambat month lengths, BS 2000-2090, one row per year.
-- Each row is the twelve month lengths in order: Baisakh, Jestha, Asar,
-- Shrawan, Bhadra, Ashoj, Kartik, Mangsir, Poush, Magh, Falgun, Chaitra.
--
-- The month lengths are the official published data: they change year to year
-- because each month begins when the Sun enters the next sidereal sign, and
-- those crossings are unevenly spaced. No formula gives them; every Nepali
-- calendar embeds this table. Vendored from nepali-date-converter
-- (github.com/subeshb1/Nepali-Date, MIT licence) via the Sambat site
-- (github.com/Aayush0966/sambat, js/bs-months.js), which publishes the same
-- table for 2000-2090 BS. Years after 2083 are projections from the
-- published tables: the committee publishes each year officially a year at
-- a time, so 2084 and later should be checked against the official patro
-- when it comes out.
--
-- This file was generated mechanically from the Sambat table; the rows were
-- not retyped by hand. See tests in the repo for the round-trip checks.

local BS_MONTHS = {
	[2000] = {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31},
	[2001] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2002] = {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2003] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2004] = {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31},
	[2005] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2006] = {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2007] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2008] = {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 29, 31},
	[2009] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2010] = {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2011] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2012] = {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30},
	[2013] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2014] = {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2015] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2016] = {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30},
	[2017] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2018] = {31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2019] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31},
	[2020] = {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30},
	[2021] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2022] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30},
	[2023] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31},
	[2024] = {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30},
	[2025] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2026] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2027] = {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31},
	[2028] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2029] = {31, 31, 32, 31, 32, 30, 30, 29, 30, 29, 30, 30},
	[2030] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2031] = {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31},
	[2032] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2033] = {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2034] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2035] = {30, 32, 31, 32, 31, 31, 29, 30, 30, 29, 29, 31},
	[2036] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2037] = {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2038] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2039] = {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30},
	[2040] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2041] = {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2042] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2043] = {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30},
	[2044] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2045] = {31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2046] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2047] = {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30},
	[2048] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2049] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30},
	[2050] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31},
	[2051] = {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30},
	[2052] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2053] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30},
	[2054] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31},
	[2055] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2056] = {31, 31, 32, 31, 32, 30, 30, 29, 30, 29, 30, 30},
	[2057] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2058] = {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31},
	[2059] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2060] = {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2061] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2062] = {30, 32, 31, 32, 31, 31, 29, 30, 29, 30, 29, 31},
	[2063] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2064] = {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2065] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2066] = {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 29, 31},
	[2067] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2068] = {31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2069] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2070] = {31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30},
	[2071] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2072] = {31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30},
	[2073] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31},
	[2074] = {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30},
	[2075] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2076] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30},
	[2077] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31},
	[2078] = {31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30},
	[2079] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2080] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30},
	[2081] = {31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31},
	[2082] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2083] = {31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30},
	[2084] = {31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30},
	[2085] = {31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30},
	[2086] = {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30},
	[2087] = {31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30},
	[2088] = {30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30},
	[2089] = {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30},
	[2090] = {30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30},
}

-- Days from civil date (Howard Hinnant's algorithm, pure integer math).
-- No os.time involved, so no timezone or daylight-saving surprises.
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

-- BS 2000-01-01 (1 Baisakh 2000) is AD 1943-04-14. Everything counts from there.
local EPOCH_DAYS = days_from_civil(1943, 4, 14)
local FIRST_YEAR = 2000
local LAST_YEAR = 2090

-- Prefix sums, built once at load: YEAR_START[y] is the day offset of
-- 1 Baisakh y from the epoch, MONTH_START[y][m] the offset of month m
-- within its year. Conversions are then O(1) lookups plus a short month
-- scan. The previous version re-summed every year from 2000 on each call
-- (~1000 table reads per conversion); the calendar panel converts ~42
-- cells per render and blew Noctalia's per-callback CPU budget, so
-- onOpen died and the panel opened black and empty.
local YEAR_START = {}
local MONTH_START = {}
do
	local offset = 0
	for y = FIRST_YEAR, LAST_YEAR do
		YEAR_START[y] = offset
		local starts = {}
		local within = 0
		for m = 1, 12 do
			starts[m] = within
			within += BS_MONTHS[y][m]
		end
		MONTH_START[y] = starts
		offset += within
	end
	YEAR_START[LAST_YEAR + 1] = offset
end
local TOTAL_DAYS = YEAR_START[LAST_YEAR + 1]

-- AD -> BS. Returns bs_year, bs_month (1-12), bs_day, or nil when the date
-- is outside the table (before BS 2000 or after BS 2090).
local function ad_to_bs(y, m, d)
	local days = days_from_civil(y, m, d) - EPOCH_DAYS
	if days < 0 or days >= TOTAL_DAYS then return nil, nil, nil end
	-- Estimate the year (BS years are 365/366 days), then adjust by at
	-- most a step or two against the prefix sums.
	local bs_year = FIRST_YEAR + math.floor(days / 365)
	if bs_year > LAST_YEAR then bs_year = LAST_YEAR end
	while days < YEAR_START[bs_year] do bs_year -= 1 end
	while days >= YEAR_START[bs_year + 1] do bs_year += 1 end
	local within = days - YEAR_START[bs_year]
	local starts = MONTH_START[bs_year]
	local bs_month = 12
	for i = 1, 12 do
		if within < starts[i] + BS_MONTHS[bs_year][i] then
			bs_month = i
			break
		end
	end
	return bs_year, bs_month, within - starts[bs_month] + 1
end

-- BS -> AD. Returns y, m, d, or nil when the date is outside the table.
local function bs_to_ad(bs_year, bs_month, bs_day)
	if bs_year < FIRST_YEAR or bs_year > LAST_YEAR then return nil, nil, nil end
	if bs_month < 1 or bs_month > 12 then return nil, nil, nil end
	if bs_day < 1 or bs_day > BS_MONTHS[bs_year][bs_month] then return nil, nil, nil end
	local days = YEAR_START[bs_year] + MONTH_START[bs_year][bs_month] + bs_day - 1
	return civil_from_days(EPOCH_DAYS + days)
end

-- A day number is independent of the active calendar, locale and DST.
local function from_day(day, mode)
	local y, m, d = civil_from_days(day)
	if mode == "AD" then return y, m, d end
	return ad_to_bs(y, m, d)
end

local function month_start(year, month, mode)
	if mode == "AD" then return days_from_civil(year, month, 1) end
	if not MONTH_START[year] then return nil end
	return EPOCH_DAYS + YEAR_START[year] + MONTH_START[year][month]
end

local first_day, last_day = EPOCH_DAYS, EPOCH_DAYS + TOTAL_DAYS - 1
local function month_range(year, month, mode)
	local start = month_start(year, month, mode)
	if not start then return nil end
	local following = month_start(year + (if month == 12 then 1 else 0), month % 12 + 1, mode)
	local finish = if following then following - 1 else last_day
	if finish < first_day or start > last_day then return nil end
	return start, finish
end

-- Keep the day of the month if possible. At a partial AD month or a
-- shorter month stop at the closest supported day.
local function shift(day, months, mode)
	local y, m, d = from_day(day, mode)
	local index = m - 1 + months
	local start, finish = month_range(y + math.floor(index / 12), index % 12 + 1, mode)
	if not start then return nil end
	return math.clamp(start + d - 1, math.max(first_day, start), math.min(last_day, finish))
end

local function iso(day)
	return string.format("%04d-%02d-%02d", civil_from_days(day))
end

return {
	first_day = first_day,
	last_day = last_day,
	day_number = days_from_civil,
	from_day = from_day,
	month_range = month_range,
	shift = shift,
	iso = iso,
	ad_to_bs = ad_to_bs,
	bs_to_ad = bs_to_ad,
	first_year = FIRST_YEAR,
	last_year = LAST_YEAR,
}
