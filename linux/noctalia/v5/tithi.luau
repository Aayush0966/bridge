--!nonstrict
-- Tithi at sunrise in Kathmandu, computed locally. No network, no packages.
--
-- The method is the one Nepal's panchang committee uses (Surya Siddhanta):
-- the Sun and Moon are the text's true (manda-corrected) positions, with the
-- committee's bija for the Moon's apogee, and the day takes the tithi running
-- at a modern sunrise in Kathmandu. Constants and method follow the
-- MIT-licensed model in github.com/Unicodist/OSN.NepaliCalendar
-- (tools/nepal-sambat/model.py), as used by the nepali-tithi package.
--
-- A tithi is a lunar day: a new one begins each time the Moon gains another
-- 12° on the Sun. Tithi 1-15 is the bright half (15 is Purnima, the full
-- moon), 16-30 is the dark half (30 is Aunsi, the new moon). Sambat shows the
-- tithi at sunrise, so one tithi can span two sunrises (repeated) or start
-- and finish between two sunrises (skipped).
--
-- Mechanical port of sources/js/tithi.js (repo Aayush0966/sambat, main).
-- JS Date.UTC(y, m, d) is days_from_civil(y, m + 1, d) * 86400000 (Hinnant).

local MS_PER_DAY = 86400000
local DEG = math.pi / 180

-- Days since the Kali epoch (mean midnight at Ujjain).
local KALI_EPOCH_JD = 588465.5 - 75.7683 / 360
local UNIX_EPOCH_JD = 2440587.5
local CIVIL_DAYS_PER_MAHAYUGA = 1577917828
local SUN_REVOLUTIONS = 4320000
local MOON_REVOLUTIONS = 57753336
-- The committee's bija: 488,199 apogee revolutions per mahayuga, not 488,203.
local MOON_APOGEE_REVOLUTIONS = 488199
local SUN_APOGEE = 77 + 17 / 60

-- Days from civil date (Howard Hinnant's algorithm, pure integer math).
-- Copied from sambat-dates.luau so this file is self-contained.
local function days_from_civil(y, m, d)
	if m <= 2 then y -= 1 end
	local era = math.floor(y / 400)
	local yoe = y - era * 400
	local mp = if m > 2 then m - 3 else m + 9
	local doy = math.floor((153 * mp + 2) / 5) + d - 1
	local doe = yoe * 365 + math.floor(yoe / 4) - math.floor(yoe / 100) + doy
	return era * 146097 + doe - 719468
end

local function normalizeDegrees(degrees)
	local wrapped = degrees % 360
	return if wrapped < 0 then wrapped + 360 else wrapped
end

-- Days since the Kali epoch for an instant (ms since the Unix epoch).
local function ahargana(ms)
	return ms / MS_PER_DAY + UNIX_EPOCH_JD - KALI_EPOCH_JD
end

-- Mean longitude from revolutions per mahayuga. The fraction of a revolution
-- is taken before scaling to degrees to keep double precision.
local function meanLongitude(revolutions, days)
	local turns = (revolutions * days) / CIVIL_DAYS_PER_MAHAYUGA
	return (turns - math.floor(turns)) * 360
end

-- The manda (equation of centre) correction with a varying epicycle.
local function manda(mean, apogee, epicycleOdd, epicycleEven)
	local anomaly = (mean - apogee) * DEG
	local epicycle = epicycleOdd - (epicycleOdd - epicycleEven) * math.abs(math.sin(anomaly))
	local correction = math.asin((epicycle / 360) * math.sin(anomaly)) / DEG
	return normalizeDegrees(mean - correction)
end

local function sunLongitude(days)
	return manda(meanLongitude(SUN_REVOLUTIONS, days), SUN_APOGEE, 14, 13 + 40 / 60)
end

local function moonLongitude(days)
	local apogee = normalizeDegrees(meanLongitude(MOON_APOGEE_REVOLUTIONS, days) + 90)
	return manda(meanLongitude(MOON_REVOLUTIONS, days), apogee, 32, 31 + 40 / 60)
end

-- Moon-minus-Sun elongation in degrees, 0-360, at an instant (ms).
local function elongationAt(ms)
	local days = ahargana(ms)
	return normalizeDegrees(moonLongitude(days) - sunLongitude(days))
end

-- Tithi 1-30 running at an instant: 15 is Purnima, 30 is Aunsi.
local function tithiAt(ms)
	return math.floor(elongationAt(ms) / 12) + 1
end

-- --- Modern sunrise in Kathmandu -------------------------------------------
-- The committee takes the tithi at a modern sunrise (upper limb, standard
-- refraction), so sunrise uses the modern Sun, not the Surya Siddhanta one.
-- Standard low-precision solar position (Meeus), good to about a minute.
local KTM_LAT = 27.7172
local KTM_LON = 85.3240

local function sunPosition(jd)
	local T = (jd - 2451545.0) / 36525
	local L0 = normalizeDegrees(280.46646 + 36000.76983 * T + 0.0003032 * T * T)
	local M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * DEG
	local C =
		(1.914602 - 0.004817 * T - 0.000014 * T * T) * math.sin(M)
		+ (0.019993 - 0.000101 * T) * math.sin(2 * M)
		+ 0.000289 * math.sin(3 * M)
	local trueLong = L0 + C
	local omega = 125.04 - 1934.136 * T
	local lambda = trueLong - 0.00569 - 0.00478 * math.sin(omega * DEG)
	local eps0 =
		23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60
	local eps = (eps0 + 0.00256 * math.cos(omega * DEG)) * DEG
	local dec = math.asin(math.sin(eps) * math.sin(lambda * DEG)) / DEG
	local ra =
		math.atan2(math.cos(eps) * math.sin(lambda * DEG), math.cos(lambda * DEG)) / DEG
	local eqTime = L0 - 0.0057183 - ra
	eqTime = ((eqTime + 180) % 360) - 180
	return dec, eqTime * 4
end

-- Sunrise (ms since the Unix epoch) on a Gregorian date, given as year,
-- month 1-12, day in UTC. Sunrise in Kathmandu falls around 00:30 UTC on
-- the same calendar date, so the UTC date is the right day to search.
local function sunriseMs(year, month, day)
	local lat = KTM_LAT * DEG
	local jd0 = days_from_civil(year, month, day) + 2440587.5
	-- Two passes: the Sun's declination at the approximate sunrise refines it.
	local noon = 720 - 4 * KTM_LON -- minutes UTC, equation of time applied below
	local rise = noon
	for _ = 1, 2 do
		local jd = jd0 + rise / 1440
		local dec, eqTime = sunPosition(jd)
		noon = 720 - 4 * KTM_LON - eqTime
		local cosH =
			(math.sin(-0.833 * DEG) - math.sin(lat) * math.sin(dec * DEG))
			/ (math.cos(lat) * math.cos(dec * DEG))
		local H = math.acos(math.max(-1, math.min(1, cosH))) / DEG
		rise = noon - H * 4
	end
	return days_from_civil(year, month, day) * MS_PER_DAY + rise * 60000
end

-- --- The tithi Sambat prints ------------------------------------------------
-- Sambat's tithi is 0-15: 0 is Aunsi, 15 is Purnima, 1-14 are Pratipada to
-- Chaturdashi, with waning saying which half of the month they fall in.
local function sunriseTithi(isoDate)
	local year = tonumber(isoDate:sub(1, 4))
	local month = tonumber(isoDate:sub(6, 7))
	local day = tonumber(isoDate:sub(9, 10))
	local f = tithiAt(sunriseMs(year, month, day)) -- 1-30
	local t = if f == 15 then 15 else f % 15
	local waning = f > 14 and f < 30
	return { t = t, waning = waning }
end

-- Tithi names, index = t (0-15), from sources/js/dates.js.
local NAMES_EN = {
	"Aunsi", "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
	"Shashthi", "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi",
	"Dwadashi", "Trayodashi", "Chaturdashi", "Purnima",
}
local NAMES_NE = {
	"औंसी", "प्रतिपदा", "द्वितीया", "तृतीया", "चतुर्थी", "पञ्चमी",
	"षष्ठी", "सप्तमी", "अष्टमी", "नवमी", "दशमी", "एकादशी",
	"द्वादशी", "त्रयोदशी", "चतुर्दशी", "पूर्णिमा",
}

-- Display name: "Aunsi" / "Purnima" bare, otherwise "Shukla X" / "Krishna X"
-- (or "शुक्ल X" / "कृष्ण X" when nepali is true).
local function tithiName(t, waning, nepali)
	local names = if nepali then NAMES_NE else NAMES_EN
	if t == 0 or t == 15 then
		return names[t + 1]
	end
	local prefix = if waning then (if nepali then "कृष्ण " else "Krishna ")
		else (if nepali then "शुक्ल " else "Shukla ")
	return prefix .. names[t + 1]
end

return {
	sunriseTithi = sunriseTithi,
	tithiName = tithiName,
}
