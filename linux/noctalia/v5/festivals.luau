-- Festivals of BS 2083, generated mechanically from
-- js/festivals.js (repo Aayush0966/sambat, main).
-- m is 1-12 (site's 0-11 converted); d is the BS day-of-month.

local FESTIVALS = {
	{ id = "new-year", m = 1, d = 1, en = "Nepali New Year", ne = "नयाँ वर्ष", icon = "sun", text = "The year turns on the first morning of Baisakh. In Bhaktapur, towering chariots and the Biska Jatra festivities mark the season.", textNe = "वैशाख १ बाट नयाँ वर्ष सुरु हुन्छ। भक्तपुरमा यही समय बिस्का जात्रामा ठूलो रथ तानिन्छ।" },
	{ id = "mata-tirtha", m = 1, d = 4, en = "Mata Tirtha Aunsi", ne = "मातातीर्थ औंसी", icon = "moon", text = "Families honour mothers with favourite foods and gifts. Many visit the pools at Matatirtha in memory of mothers who have passed away.", textNe = "आमालाई मन पर्ने परिकार र उपहार दिने दिन हो। आमा गुमाएकाहरू मातातीर्थ कुण्डमा सम्झना गर्न जान्छन्।" },
	{ id = "buddha-jayanti", m = 1, d = 18, en = "Buddha Jayanti", ne = "बुद्ध जयन्ती", icon = "lamp", text = "At Lumbini, pilgrims gather around the Maya Devi Temple. This full moon commemorates the birth, enlightenment and passing of the Buddha.", textNe = "लुम्बिनीको मायादेवी मन्दिरमा तीर्थयात्री भेला हुन्छन्। यस पूर्णिमामा बुद्धको जन्म, ज्ञानप्राप्ति र महापरिनिर्वाण सम्झिइन्छ।" },
	{ id = "ganga-dashahara", m = 2, d = 12, en = "Ganga Dashahara", ne = "गङ्गा दशहरा", icon = "flower", text = "Rivers become places of prayer on the day that remembers the descent of the Ganga to earth.", textNe = "गङ्गा पृथ्वीमा अवतरण गरेको सम्झनामा नदीमा स्नान र पूजा गरिन्छ।" },
	{ id = "republic-day", m = 2, d = 15, en = "Republic Day", ne = "गणतन्त्र दिवस", icon = "mountain", text = "On Jestha 15 in 2065 BS, the first Constituent Assembly declared Nepal a republic.", textNe = "२०६५ जेठ १५ मा संविधानसभाको पहिलो बैठकले नेपाललाई गणतन्त्र घोषणा गरेको सम्झना गरिन्छ।" },
	{ id = "sithi-nakha", m = 3, d = 6, en = "Sithi Nakha", ne = "सिठी नखः", icon = "flower", text = "Before the monsoon, Newar communities clean wells and water spouts together. Lentil patties called wo are a favourite at home.", textNe = "वर्षाअघि नेवार समुदायमा इनार र ढुङ्गेधारा सफा गर्ने अनि घरमा वः खाने चलन छ।" },
	{ id = "dhan-diwas", m = 3, d = 15, en = "Dhan Diwas", ne = "धान दिवस", icon = "sun", text = "In flooded paddies, lines of planters set out rice seedlings to the rhythm of Asare songs. A bowl of dahi chiura follows the work.", textNe = "असारे गीत गाउँदै रोपारहरूले हिलोमा धान रोप्छन्। रोपाइँपछि दही चिउरा खाने चलन छ।" },
	{ id = "guru-purnima", m = 4, d = 13, en = "Guru Purnima", ne = "गुरु पूर्णिमा", icon = "moon", text = "Students return to their teachers with flowers, letters and thanks on this full moon.", textNe = "पूर्णिमामा विद्यार्थीले फूल र शुभकामना दिएर गुरुहरूप्रति आभार व्यक्त गर्छन्।" },
	{ id = "kheer", m = 4, d = 15, en = "Kheer Khane Din", ne = "खीर खाने दिन", icon = "flower", text = "Milk, rice and cardamom simmer slowly together. Families share the sweet pudding in the middle of the monsoon.", textNe = "वर्षाको बीचमा दूध, चामल र सुकुमेल पकाएर परिवारसँग खीर खाने चलन छ।" },
	{ id = "nag-panchami", m = 5, d = 1, en = "Nag Panchami", ne = "नाग पञ्चमी", icon = "flower", text = "Images of serpents appear above doorways as families honour the nagas, guardians of springs and lakes.", textNe = "धारा र तालका रक्षक मानिने नागको पूजा गरेर घरको ढोकामाथि नागको चित्र टाँसिन्छ।" },
	{ id = "janai-purnima", m = 5, d = 12, en = "Janai Purnima", ne = "जनै पूर्णिमा", icon = "moon", text = "Sacred threads are renewed on the full moon. In Newar homes a pot of kwati brings nine kinds of sprouted beans together.", textNe = "पूर्णिमामा जनै फेरिन्छ र रक्षासूत्र बाँधिन्छ। नेवार घरमा नौथरी टुसाएका गेडागुडीको क्वाँटी पकाइन्छ।" },
	{ id = "gai-jatra", m = 5, d = 13, en = "Gai Jatra", ne = "गाईजात्रा", icon = "star", text = "Families who lost someone in the past year join processions. Humour and satire are part of the public remembrance.", textNe = "गएको वर्ष आफन्त गुमाएका परिवार जात्रामा सहभागी हुन्छन्। हास्य र व्यङ्ग्य पनि यस पर्वका अङ्ग हुन्।" },
	{ id = "janmashtami", m = 5, d = 19, en = "Krishna Janmashtami", ne = "कृष्ण जन्माष्टमी", icon = "lamp", text = "Devotees gather at Krishna Mandir in Patan. Hymns continue into the night to celebrate Krishna’s birth.", textNe = "कृष्णको जन्मोत्सवमा पाटनको कृष्ण मन्दिरमा भक्तजन भेला भएर रातिसम्म भजन गाउँछन्।" },
	{ id = "teej", m = 5, d = 29, en = "Haritalika Teej", ne = "हरितालिका तीज", icon = "flower", text = "After gathering for dar the evening before, many women observe a fast, sing, dance and visit Shiva temples.", textNe = "अघिल्लो साँझ दर खाएपछि धेरै महिला व्रत बस्छन्, नाचगान गर्छन् र शिव मन्दिर जान्छन्।" },
	{ id = "constitution-day", m = 6, d = 3, en = "Constitution Day", ne = "संविधान दिवस", icon = "mountain", text = "This day remembers the promulgation of Nepal’s constitution on Ashoj 3, 2072 BS.", textNe = "२०७२ असोज ३ मा नेपालको संविधान जारी भएको दिनको सम्झना गरिन्छ।" },
	{ id = "indra-jatra", m = 6, d = 9, en = "Indra Jatra", ne = "इन्द्रजात्रा", icon = "star", text = "Kathmandu’s streets fill with masked dances and the chariot procession of the living goddess Kumari.", textNe = "काठमाडौँका गल्लीमा मुखौटा नृत्य देखाइन्छ र जीवित देवी कुमारीको रथ तानिन्छ।" },
	{ id = "ghatasthapana", m = 6, d = 25, en = "Ghatasthapana", ne = "घटस्थापना", icon = "flower", text = "Dashain begins with a vessel of water and seeds sown in sand. The tender shoots will become jamara for tika.", textNe = "कलश स्थापना गरेर बालुवामा जमरा राखेसँगै दशैँ सुरु हुन्छ। यी टुसा टीकाको दिन प्रयोग गरिन्छन्।" },
	{ id = "phulpati", m = 6, d = 31, en = "Phulpati", ne = "फूलपाती", icon = "flower", text = "A ceremonial gathering of leaves, flowers and sacred plants marks the seventh day of Dashain. One procession brings these offerings from Gorkha to Hanuman Dhoka in Kathmandu.", textNe = "दशैँको सातौँ दिन फूल, पात र पवित्र वनस्पति दशैँघरमा भित्र्याइन्छ। गोरखाबाट पनि फूलपाती काठमाडौंको हनुमानढोकामा ल्याइन्छ।" },
	{ id = "maha-ashtami", m = 7, d = 1, en = "Maha Ashtami", ne = "महाअष्टमी", icon = "lamp", text = "The night of Kali, Durga at her fiercest. Many homes and temples make an offering on the eighth day of Dashain.", textNe = "कालीको रात, दुर्गाको सबैभन्दा उग्र रूप। दशैँको आठौँ दिन धेरै घर र मन्दिरमा भोग चढाइन्छ।" },
	{ id = "maha-navami", m = 7, d = 3, en = "Maha Navami", ne = "महानवमी", icon = "star", text = "Tools, cars and machines are blessed. In Kathmandu, Taleju temple opens to the public for this one day.", textNe = "औजार, गाडी र मेसिनको पूजा हुन्छ। काठमाडौँको तलेजु मन्दिर यही एक दिन सबैका लागि खुल्छ।" },
	{ id = "vijaya-dashami", m = 7, d = 4, en = "Vijaya Dashami", ne = "विजया दशमी", icon = "sun", text = "Younger relatives travel home for tika, jamara and blessings. Visits often continue until the full moon.", textNe = "मान्यजनबाट टीका, जमरा र आशीर्वाद लिन परिवार घर फर्किन्छ। भेटघाट पूर्णिमासम्म पनि चल्छ।" },
	{ id = "kojagrat", m = 7, d = 8, en = "Kojagrat Purnima", ne = "कोजाग्रत पूर्णिमा", icon = "moon", text = "The last day of Dashain. People stay up late for Laxmi, who is said to walk by and ask who is awake.", textNe = "दशैँको अन्तिम दिन। को जागा छ भनेर सोध्ने लक्ष्मीका लागि मानिसहरू अबेरसम्म जाग्छन्।" },
	{ id = "kag-tihar", m = 7, d = 21, en = "Kag Tihar", ne = "काग तिहार", icon = "sun", text = "Tihar begins. Crows, the messengers of Yama, are fed first in the morning.", textNe = "तिहार सुरु हुन्छ। यमराजका दूत मानिने कागलाई बिहानै सबैभन्दा पहिले खुवाइन्छ।" },
	{ id = "laxmi-puja", m = 7, d = 22, en = "Laxmi Puja", ne = "लक्ष्मी पूजा", icon = "lamp", text = "Rows of oil lamps trace a path from the doorway into the home to welcome Laxmi during Tihar.", textNe = "तिहारमा लक्ष्मीको स्वागत गर्न ढोकादेखि घरभित्रसम्म दियो बालेर बाटो सजाइन्छ।" },
	{ id = "kukur-tihar", m = 7, d = 22, en = "Kukur Tihar", ne = "कुकुर तिहार", icon = "flower", text = "A whole day to thank dogs. At home or on the street, each one gets a marigold garland, a red tika and a good meal.", textNe = "कुकुरलाई धन्यवाद दिने दिन। घर होस् वा सडक, हरेक कुकुरले सयपत्रीको माला, रातो टीका र मीठो खाना पाउँछ।" },
	{ id = "mha-puja", m = 7, d = 24, en = "Gobardhan and Mha Puja", ne = "गोवर्धन पूजा र म्ह पूजा", icon = "flower", text = "Farmers honour their oxen. Newar families bless their own body and spirit before a row of mandalas, and Nepal Sambat 1147 begins.", textNe = "किसानले गोरुको पूजा गर्छन्। नेवार परिवार मण्डल अगाडि बसेर आफ्नै शरीर र आत्माको पूजा गर्छन्, र नेपाल संवत् ११४७ सुरु हुन्छ।" },
	{ id = "bhai-tika", m = 7, d = 25, en = "Bhai Tika", ne = "भाइटीका", icon = "flower", text = "Siblings exchange gifts and blessings. Seven colours of tika and garlands of makhamali express wishes for a long life.", textNe = "दिदीबहिनी र दाजुभाइले सप्तरङ्गी टीका र मखमलीको माला लगाएर दीर्घायुको कामना गर्छन्।" },
	{ id = "chhath", m = 7, d = 29, en = "Chhath", ne = "छठ", icon = "sun", text = "Families carry baskets of offerings to the water’s edge to honour the setting sun and return for sunrise.", textNe = "अस्ताउँदो सूर्यलाई अर्घ्य दिन परिवार पूजा सामग्री लिएर घाटमा पुग्छन् र बिहान उदाउँदो सूर्यको पूजा गर्छन्।" },
	{ id = "guru-nanak", m = 8, d = 8, en = "Guru Nanak Jayanti", ne = "गुरु नानक जयन्ती", icon = "sun", text = "Sikh families celebrate the birth of Guru Nanak. At a gurdwara, hymns and prayers are followed by langar, a meal shared by everyone.", textNe = "गुरु नानकको जन्मजयन्तीमा सिख समुदाय गुरुद्वारामा भजन र प्रार्थना गरी लङ्गरमा सहभागी हुन्छ।" },
	{ id = "bala-chaturdashi", m = 8, d = 21, en = "Bala Chaturdashi", ne = "बाला चतुर्दशी", icon = "lamp", text = "Families remember loved ones who have died. At Pashupatinath, many keep an overnight vigil and scatter seeds along the sacred paths at dawn.", textNe = "दिवंगत परिवारजनको सम्झनामा पशुपतिनाथमा रातभर दीप बाली बिहान शतबीज छर्ने चलन छ।" },
	{ id = "vivah-panchami", m = 8, d = 28, en = "Vivah Panchami", ne = "विवाह पञ्चमी", icon = "flower", text = "Janakpur celebrates the wedding of Sita and Ram. Processions lead to the wedding ceremonies, held on the fifth tithi of the waxing fortnight.", textNe = "जनकपुरमा सीता र रामको विवाहको सम्झनामा शोभायात्रा र विवाह समारोह गरिन्छ।" },
	{ id = "yomari", m = 9, d = 9, en = "Yomari Punhi", ne = "यःमरि पुन्हि", icon = "moon", text = "At the harvest full moon, Newar families steam rice-flour dumplings filled with chaku or khuwa. The date follows the Moon. Udhauli also falls on this day.", textNe = "धान भित्र्याएपछि पूर्णिमामा नेवार परिवारले चाकु वा खुवा भरेर यःमरि बनाउँछन्। यसै दिन उधौली पर्व पनि पर्छ।" },
	{ id = "christmas", m = 9, d = 10, en = "Christmas", ne = "क्रिसमस", icon = "star", text = "Christians celebrate the birth of Jesus with church services, carols and shared meals. December 25 stays fixed in the Gregorian calendar.", textNe = "येशू ख्रीष्टको जन्मको अवसरमा चर्चमा प्रार्थना, भजन र सामूहिक भोजन गरिन्छ। यो हरेक वर्ष डिसेम्बर २५ मा पर्छ।" },
	{ id = "tamu-lhosar", m = 9, d = 15, en = "Tamu Lhosar", ne = "तमु ल्होसार", icon = "mountain", text = "On Poush 15, Gurung families welcome a new year. Elders give blessings, relatives gather over a feast, and music and dancing bring the community together.", textNe = "पुष १५ मा गुरुङ समुदायले नयाँ वर्ष मनाउँछ। मान्यजनबाट आशीर्वाद लिने, परिवारसँग खाने र नाचगान गर्ने चलन छ।" },
	{ id = "tola-lhosar", m = 9, d = 24, en = "Tola Lhosar", ne = "तोल ल्होसार", icon = "sun", text = "Tola Lhosar marks the new year for some Himalayan communities. Families gather for blessings and meals. The day follows the lunar calendar.", textNe = "केही हिमाली समुदायले चन्द्र पात्रोअनुसार तोल ल्होसारमा नयाँ वर्ष मनाउँछन्। परिवार भेला भई शुभकामना साटासाट गरिन्छ।" },
	{ id = "prithvi-jayanti", m = 9, d = 27, en = "Prithvi Jayanti", ne = "पृथ्वी जयन्ती", icon = "mountain", text = "Poush 27 marks the birth of Prithvi Narayan Shah. The date is also observed as National Unity Day in Nepal.", textNe = "पुष २७ मा पृथ्वीनारायण शाहको जन्मजयन्ती र राष्ट्रिय एकता दिवस मनाइन्छ।" },
	{ id = "maghe-sankranti", m = 10, d = 1, en = "Maghe Sankranti", ne = "माघे सङ्क्रान्ति", icon = "sun", text = "The first day of Magh marks a solar transition. Many families share sesame sweets, ghee, chaku and yams. Tharu communities celebrate Maghi.", textNe = "माघको पहिलो दिन घिउ, चाकु, तरुल र तिलका लड्डु खाने चलन छ। थारू समुदायले माघी मनाउँछ।" },
	{ id = "sonam-lhosar", m = 10, d = 24, en = "Sonam Lhosar", ne = "सोनाम ल्होछार", icon = "mountain", text = "Tamang communities welcome a new year with visits, music and dancing. The new lunar month begins just after Aunsi.", textNe = "तामाङ समुदायले नयाँ वर्षको अवसरमा भेटघाट र नाचगान गर्दै सोनाम ल्होछार मनाउँछ।" },
	{ id = "saraswati", m = 10, d = 28, en = "Saraswati Puja", ne = "सरस्वती पूजा", icon = "flower", text = "On the fifth tithi of the waxing fortnight, students honour Saraswati, goddess of learning and the arts. Many children write their first letters.", textNe = "शुक्ल पञ्चमीमा विद्यार्थीले विद्याकी देवी सरस्वतीको पूजा गर्छन्। बालबालिकालाई अक्षर चिनाउने चलन पनि छ।" },
	{ id = "democracy-day", m = 11, d = 7, en = "Democracy Day", ne = "प्रजातन्त्र दिवस", icon = "mountain", text = "Falgun 7 commemorates the end of Rana rule in Nepal in 2007 BS.", textNe = "२००७ फागुन ७ मा राणा शासन अन्त्य भएको सम्झनामा प्रजातन्त्र दिवस मनाइन्छ।" },
	{ id = "shivaratri", m = 11, d = 22, en = "Maha Shivaratri", ne = "महाशिवरात्रि", icon = "lamp", text = "At Pashupatinath, lamps and fires burn through a night of prayer dedicated to Shiva.", textNe = "शिवको आराधनामा पशुपतिनाथमा रातभर दीप र धुनी बालिन्छ।" },
	{ id = "holi-hills", m = 12, d = 7, en = "Holi · Hills", ne = "फागु पूर्णिमा · पहाड", icon = "flower", text = "The streets turn bright with coloured powder. In Kathmandu the raising of the chir pole signals the approach of Holi.", textNe = "काठमाडौँमा चीर ठड्याएपछि होलीको रौनक सुरु हुन्छ। रङ र अबिरले सडक रङ्गिन्छन्।" },
	{ id = "holi-terai", m = 12, d = 8, en = "Holi · Terai", ne = "होली · तराई", icon = "flower", text = "In the Terai, celebrations continue with songs, coloured powder and visits to friends and neighbours.", textNe = "तराईमा फागु गीत, अबिर र छिमेकीसँगको भेटघाटले होली मनाइन्छ।" },
	{ id = "ghode-jatra", m = 12, d = 23, en = "Ghode Jatra", ne = "घोडेजात्रा", icon = "star", text = "Crowds gather around Tundikhel in Kathmandu to watch horses race and perform in formation.", textNe = "काठमाडौँको टुँडिखेल वरिपरि घोडादौड र घोडचढी कला हेर्न मानिसहरू भेला हुन्छन्।" },
}

-- Indexed by month*100+day at load: the panel asks once per grid cell
-- (~42 per render) and scanning all festivals each time helped blow
-- Noctalia's per-callback CPU budget.
local BY_DATE = {}
for _, f in FESTIVALS do
	local key = f.m * 100 + f.d
	local list = BY_DATE[key]
	if list == nil then
		list = {}
		BY_DATE[key] = list
	end
	table.insert(list, f)
end
local EMPTY = {}

-- Festivals on a BS date. Only BS 2083 has data; other years return empty.
local function festivals_on(bs_year, bs_month, bs_day)
	if bs_year ~= 2083 then return EMPTY end
	return BY_DATE[bs_month * 100 + bs_day] or EMPTY
end

return {
	FESTIVALS = FESTIVALS,
	festivals_on = festivals_on,
}
