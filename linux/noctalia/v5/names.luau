-- Shared by the bar and the calendar. Month filenames follow the Sambat site.
local months = {
	BS = { "Baisakh", "Jestha", "Asar", "Shrawan", "Bhadra", "Ashoj",
		"Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra" },
	AD = { "January", "February", "March", "April", "May", "June",
		"July", "August", "September", "October", "November", "December" },
}
local nepali = {
	BS = { "वैशाख", "जेठ", "असार", "साउन", "भदौ", "असोज", "कात्तिक", "मंसिर", "पुष", "माघ", "फागुन", "चैत" },
	AD = { "जनवरी", "फेब्रुअरी", "मार्च", "अप्रिल", "मे", "जुन", "जुलाई", "अगस्ट", "सेप्टेम्बर", "अक्टोबर", "नोभेम्बर", "डिसेम्बर" },
}
local digits = { "०", "१", "२", "३", "४", "५", "६", "७", "८", "९" }

local function number(n, ne)
	if not ne then return tostring(n) end
	return (tostring(n):gsub("%d", function(d) return digits[tonumber(d) + 1] end))
end

local function month(mode, m, ne)
	return (if ne then nepali else months)[mode][m]
end

local function date(mode, ne, y, m, d)
	return number(d, ne) .. " " .. month(mode, m, ne) .. " " .. number(y, ne)
end

return { number = number, month = month, date = date }
