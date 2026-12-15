const keys = [
  'hello',
  'scan',
  'verifying',
  'retry',
  'fail',
  'morning',
  'noon',
  'night',
  'before',
  'after',
  'take',
  'taken',
  'missed',
  'pending',
  'due',
  'advice',
  'alreadyTaken',
  'home',
  'history',
  'care',
  'settings',
  'call',
  'confirm',
  'cancel',
  'nonum',
  'voice',
  'auto',
  'slow',
  'notify',
  'demo',
  'offline',
  'listen',
  'later',
  'week',
  'days',
  'play',
  'pause',
  'resume',
  'replay',
  'slowMode',
  'playing',
  'paused',
  'tabletOne',
  'tabletMany',
  'noDosesSlot',
  'mascotLabel',
  'progressLabel',
  'phoneLabel',
  'resetQr',
  'durationLabel',
  'atTime',
  'evening',
  'with',
  'any',
  'medicine',
  'whenNeeded',
  'spoonOne',
  'spoonMany',
  'invite',
  'share',
];

const pack = (str) =>
  Object.fromEntries(str.split('|').map((v, i) => [keys[i], v]));

const translations = {
  en: pack(
    'Hello|Scan QR code|Checking|Try again|Could not verify. Please scan again.|Morning|Noon|Night|Before food|After food|Mark dose as taken|Taken|Missed|Not yet time|Due now|Do not take an extra dose. Contact your caregiver.|Already recorded for this time. Do not take another dose.|Home|History|Caregiver|Settings|Call caregiver|Confirm call|Cancel|Add caregiver number in Settings|Voice|Speak automatically|Slow voice|Reminders|Demo mode: allow any time|Saved offline on this device|Listen|Opens one hour before scheduled time|Last 7 days|Days|Play instruction|Pause instruction|Resume instruction|Replay instruction|Slow speech|Playing instruction|Speech paused|1 tablet|tablets|No medicine scheduled|Dawai Dost companion|Daily dose progress|Caregiver phone number|Return to QR verification|Treatment day|at|Evening|With food|Any time|Medicine|Only when needed|1 spoon|spoons|Caregiver invite|Share with caregiver'
  ),
  hi: pack(
    'नमस्ते|QR कोड स्कैन करें|जाँच हो रही है|फिर कोशिश करें|पहचान नहीं हुई। दोबारा स्कैन करें।|सुबह|दोपहर|रात|खाने से पहले|खाने के बाद|दवा ले ली दर्ज करें|ली गई|छूट गई|अभी समय नहीं हुआ|अभी लेने का समय है|अतिरिक्त खुराक न लें। अपने देखभालकर्ता से संपर्क करें।|इस समय की खुराक पहले से दर्ज है। दोबारा न लें।|होम|इतिहास|देखभालकर्ता|सेटिंग|देखभालकर्ता को कॉल करें|कॉल की पुष्टि करें|रद्द करें|सेटिंग में देखभालकर्ता का नंबर जोड़ें|आवाज़|अपने आप बोलें|धीमी आवाज़|रिमाइंडर|डेमो मोड: किसी भी समय|फ़ोन में ऑफ़लाइन सहेजा गया|सुनें|निर्धारित समय से एक घंटा पहले खुलेगा|पिछले 7 दिन|दिन|निर्देश सुनें|रोकें|फिर से चलाएँ|शुरू से सुनें|धीमी गति|बोल रहा है|रुका हुआ है|1 गोली|गोलियाँ|कोई दवा निर्धारित नहीं|दवाई दोस्त साथी|दैनिक खुराक प्रगति|देखभालकर्ता फ़ोन नंबर|QR जाँच पर वापस जाएँ|उपचार का दिन|समय|शाम|खाने के साथ|कभी भी|दवा|ज़रूरत होने पर ही|1 चम्मच|चम्मच|देखभालकर्ता आमंत्रण|देखभालकर्ता को भेजें'
  ),
};

export const medSpokenNames = {
  amoxicillin: {
    en: 'Amoxicillin 500 milligrams',
    hi: 'एमोक्सिसिलिन 500 मिलीग्राम',
  },
  pantoprazole: {
    en: 'Pantoprazole 40 milligrams',
    hi: 'पैंटोप्राज़ोल 40 मिलीग्राम',
  },
  cetirizine: {
    en: 'Cetirizine 10 milligrams',
    hi: 'सेटिरिज़िन 10 मिलीग्राम',
  },
};

export function getMedSpeechLabel(med, lang = 'en') {
  if (med.live) {
    // Live plans carry no names (zero-text rule): "Medicine 1", "Medicine 2", ...
    const t = translations[lang] || translations.en;
    return `${t.medicine} ${med.index + 1}`;
  }
  return medSpokenNames[med.id]?.[lang] || medSpokenNames[med.id]?.en || med.label;
}

/** "1 tablet", "2 tablets", "1 spoon"... for a medicine at a slot. */
export function qtySpeech(med, slot, lang = 'en') {
  const t = translations[lang] || translations.en;
  const q = med.dose && med.dose[slot] ? med.dose[slot] : med.qty;
  if (med.unit === 'ml') {
    const spoons = Math.max(0.5, Math.round((q / 5) * 2) / 2);
    return spoons === 1 ? t.spoonOne : `${spoons} ${t.spoonMany}`;
  }
  return q === 1 ? t.tabletOne : `${q} ${t.tabletMany}`;
}

export function buildDoseSpeech(med, slot, status, lang = 'en') {
  const t = translations[lang] || translations.en;
  const medName = getMedSpeechLabel(med, lang);
  const qtyText = med.asNeeded ? t.whenNeeded : qtySpeech(med, slot, lang);
  const food = med.food && med.food !== 'any' ? ` ${t[med.food]}.` : '';
  const base = `${medName}. ${med.asNeeded ? '' : `${t[slot]}. `}${qtyText}.${food}`;

  if (status === 'missed') {
    return `${base} ${t.missed}. ${t.advice}`;
  }
  if (status === 'taken') {
    return `${base} ${t.taken}.`;
  }
  return base;
}

export function buildSummarySpeech(userName, done, total, nextDose, lang = 'en') {
  const t = translations[lang] || translations.en;
  const hello = userName ? `${t.hello} ${userName}.` : `${t.hello}.`;
  if (done >= total && total > 0) {
    return `${hello} ${done} / ${total}. ${t.taken}.`;
  }
  if (nextDose) {
    return `${hello} ${buildDoseSpeech(nextDose.med, nextDose.slot, nextDose.status, lang)}`;
  }
  return hello;
}

export default translations;
