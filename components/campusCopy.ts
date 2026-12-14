export const languages = { en:'English', te:'తెలుగు', hi:'हिन्दी' }
export type Language = keyof typeof languages
export const copy = {
  en: {
    intro:'Already pay for mess? Plan only the meals you buy outside.',
    search:'Search dishes, restaurants or cuisines', pickup:'Campus pickup', from:'Meals from', group:'Group size',
    filters:['All prices','Under ₹100','Campus combos','Daily budget','20g+ protein','Up to 500 kcal'],
    diets:['All','Veg','Non-Veg','Vegan'], book:'Book', plans:'Choose plan', top:'Top up', orders:'My orders',
    review:'Review booking', point:'Pickup point', points:['Campus gate','Hostel lobby'], reserve:'Reserve meal',
    total:'Reservation total', track:'Track order', close:'Close', available:'available', perDay:'per day',
    days:'Days you plan to buy meals', allDays:'All remaining days', more:'More meals', clear:'Clear filters',
    hold:'Held for 30 minutes. Deducted only at QR pickup. No real order or charge.',
    plan:'Choose a 30-day budget', cancel:'Cancel reservation', pay:'Pay only at pickup',
    sample:'Sample prices, photos and nutrition. One wallet and pickup per group.',
    help:'Select a meal and pickup point. Show staff the QR when ready. Cancellation or expiry releases the hold.',
    status:['Reserved','Preparing','On the way','Ready for pickup','Picked up','Cancelled','Expired']
  },
  te: {
    intro:'మెస్ ఫీజు కడుతున్నారా? బయట తినే భోజనాలకు మాత్రమే బడ్జెట్ పెట్టుకోండి.',
    search:'వంటకం లేదా రెస్టారెంట్ వెతకండి', pickup:'క్యాంపస్ పికప్', from:'భోజనాల ప్రారంభ ధర', group:'సభ్యుల సంఖ్య',
    filters:['అన్ని ధరలు','₹100 కంటే తక్కువ','క్యాంపస్ కాంబోలు','రోజువారీ బడ్జెట్','20 గ్రా పైగా ప్రోటీన్','500 కేలరీల వరకు'],
    diets:['అన్నీ','శాకాహారం','మాంసాహారం','వీగన్'], book:'బుక్', plans:'ప్లాన్ ఎంచుకోండి', top:'టాప్ అప్', orders:'నా ఆర్డర్లు',
    review:'బుకింగ్ వివరాలు', point:'పికప్ స్థలం', points:['క్యాంపస్ గేట్','హాస్టల్ లాబీ'], reserve:'బుక్ చేయండి',
    total:'మొత్తం', track:'ఆర్డర్ స్థితి', close:'మూసివేయండి', available:'అందుబాటులో ఉంది', perDay:'రోజుకు',
    days:'ఎన్ని రోజులు భోజనం కొనాలి?', allDays:'మిగిలిన అన్ని రోజులు', more:'మరిన్ని భోజనాలు', clear:'ఫిల్టర్లు తొలగించండి',
    hold:'మొత్తం 30 నిమిషాలు నిలిపి ఉంచుతాం. QR స్కాన్ చేసినప్పుడే తగ్గుతుంది. ఇది డెమో మాత్రమే.',
    plan:'30 రోజుల బడ్జెట్ ఎంచుకోండి', cancel:'బుకింగ్ రద్దు చేయండి', pay:'భోజనం తీసుకున్నప్పుడే చెల్లింపు',
    sample:'ధరలు, చిత్రాలు, పోషక విలువలు నమూనాలు మాత్రమే. బృందానికి ఒకే వాలెట్, ఒకే పికప్.',
    help:'భోజనం, పికప్ స్థలం ఎంచుకోండి. భోజనం సిద్ధమైనప్పుడు సిబ్బందికి QR కోడ్ చూపండి. రద్దు చేస్తే లేదా గడువు ముగిస్తే మొత్తం తిరిగి అందుబాటులోకి వస్తుంది.',
    status:['బుక్ అయింది','తయారవుతోంది','దారిలో ఉంది','సిద్ధంగా ఉంది','తీసుకున్నారు','రద్దయింది','గడువు ముగిసింది']
  },
  hi: {
    intro:'मेस की फीस भरते हैं? सिर्फ बाहर के खाने का बजट बनाएं।',
    search:'खाना या रेस्तरां खोजें', pickup:'कैंपस पिकअप', from:'खाने की शुरुआती कीमत', group:'लोगों की संख्या',
    filters:['सभी कीमतें','₹100 से कम','कैंपस कॉम्बो','दैनिक बजट','20 ग्राम या अधिक प्रोटीन','500 कैलोरी तक'],
    diets:['सभी','शाकाहारी','मांसाहारी','वीगन'], book:'बुक करें', plans:'प्लान चुनें', top:'टॉप अप', orders:'मेरे ऑर्डर',
    review:'बुकिंग की जाँच करें', point:'पिकअप की जगह', points:['कैंपस गेट','हॉस्टल लॉबी'], reserve:'खाना बुक करें',
    total:'कुल राशि', track:'ऑर्डर की स्थिति', close:'बंद करें', available:'उपलब्ध', perDay:'प्रति दिन',
    days:'कितने दिन खाना खरीदेंगे?', allDays:'सभी बचे हुए दिन', more:'अन्य विकल्प', clear:'फ़िल्टर हटाएँ',
    hold:'राशि 30 मिनट रोकी जाएगी और QR स्कैन पर ही कटेगी। यह डेमो है। कोई असली भुगतान नहीं होगा।',
    plan:'30 दिन का बजट चुनें', cancel:'बुकिंग रद्द करें', pay:'खाना मिलने पर ही भुगतान',
    sample:'कीमतें, तस्वीरें और पोषण की जानकारी उदाहरण हैं। समूह के लिए एक वॉलेट और एक पिकअप।',
    help:'खाना और पिकअप की जगह चुनें। खाना तैयार होने पर स्टाफ को QR कोड दिखाएँ। बुकिंग रद्द होने या समय खत्म होने पर राशि वापस उपलब्ध होगी।',
    status:['बुक हुआ','तैयार हो रहा है','रास्ते में है','पिकअप के लिए तैयार','मिल गया','रद्द हुआ','समय समाप्त']
  }
}
