export const FIELDS = ['name', 'strength', 'dose', 'frequency', 'food', 'duration'] as const
export type Field = typeof FIELDS[number]
export type Med = Record<Field, string> & {
  color: string
  shape: string
  // Live data (from the backend). The mock records below leave these out.
  lineIndex?: number
  slots?: number[] // quantity per intake: morning, afternoon, evening, night
  unit?: string // tablet | capsule | ml | drops | ...
  asNeeded?: boolean
  maxPerDay?: number | null
  live?: boolean // true for medicines from the backend (no invented amounts)
}

/** Quantities for morning, afternoon, evening, night. Old 3-part "1-0-1" = morning-afternoon-night. */
export const slotsOf = (m: Med): number[] => {
  if (m.slots) return m.slots
  const p = m.frequency.split('-').map(v => +v || 0)
  const per = +m.dose || 1
  return (p.length === 3 ? [p[0], p[1], 0, p[2]] : [p[0] || 0, p[1] || 0, p[2] || 0, p[3] || 0]).map(v => v * per)
}

export const LINES = [
  'Amoxicillin 500mg 1 tab 1-1-1 after food 5 days',
  'Pantoprazole 40mg 1 tab 1-0-0 before food 5 days',
  'Cetirizine 10mg 1 tab 0-0-1 after food 3 days',
]

const med = (
  name: string,
  strength: string,
  frequency: string,
  food: string,
  duration: string,
  color = '',
  shape = '',
): Med => ({ name, strength, dose: '1', frequency, food, duration, color, shape })

export const GEMINI: Med[] = [
  med('Amoxicillin', '500mg', '1-0-1', 'after', '5', '#FF967B', '50%'),
  med('Pantoprazole', '40mg', '1-0-0', 'before', '5', '#F0E7DA', '6px'),
  med('Cetirizine', '10mg', '0-0-1', 'after', '3', '#70D2BE', '50% 50% 6px 6px'),
]

export const ADAPTION: Med[] = [
  { ...GEMINI[0] },
  { ...GEMINI[1] },
  { ...GEMINI[2], duration: '5' },
]

// Rules Parser: reads the raw text lines on its own
export const parse = (l: string): Record<Field, string> => {
  const m = l.match(/^(\S+) (\d+mg) (\d+) tab (\d-\d-\d) (after|before) food (\d+) days$/)
  const [, name = '', strength = '', dose = '', frequency = '', food = '', duration = ''] = m ?? []
  return { name, strength, dose, frequency, food, duration }
}

export const RULES = LINES.map(parse)

export const fieldDiffers = (i: number, f: Field): boolean =>
  new Set([GEMINI[i][f], ADAPTION[i][f], RULES[i][f]]).size > 1

export const DISCREPANCY_FLAGS: string[] = GEMINI.flatMap((_, i) =>
  FIELDS.filter(f => fieldDiffers(i, f)).map(f => `${i}.${f}`),
)

// When a real prescription is loaded, the open count comes from the backend review instead of the mock.
let LIVE_OPEN: number | null = null
export const setLiveOpen = (n: number | null) => {
  LIVE_OPEN = n
}
export const countUnresolved = (resolved: string[]): number =>
  LIVE_OPEN ?? DISCREPANCY_FLAGS.filter(k => !resolved.includes(k)).length

export type Lang = 'en' | 'hi' | 'ta'

export const L = {
  en: {
    label: 'English',
    code: 'en-IN',
    times: ['Morning', 'Afternoon', 'Evening', 'Night'],
    food: { before: 'before food', after: 'after food', with: 'with food', any: 'any time' },
    unit: { tablet: 'tablet', capsule: 'capsule', ml: 'ml', drops: 'drops', other: 'dose' },
    days: (n: string) => `for ${n} days`,
    sos: 'only when needed',
    max: (n: number) => `at most ${n} a day`,
    q: 'When do you take this? Tap all times.',
    fq: 'Before or after food?',
    yes: 'Well done!',
    no: 'Let’s go over it together.',
    say: (m: Med, t: string, f: string) =>
      `${m.name} ${m.strength}: ${m.dose} tablet, ${t}, ${f}, for ${m.duration} days.`,
  },
  hi: {
    label: 'हिन्दी',
    code: 'hi-IN',
    times: ['सुबह', 'दोपहर', 'शाम', 'रात'],
    food: { before: 'खाने से पहले', after: 'खाने के बाद', with: 'खाने के साथ', any: 'कभी भी' },
    unit: { tablet: 'गोली', capsule: 'कैप्सूल', ml: 'एमएल', drops: 'बूँद', other: 'खुराक' },
    days: (n: string) => `${n} दिन तक`,
    sos: 'ज़रूरत होने पर ही',
    max: (n: number) => `दिन में ज़्यादा से ज़्यादा ${n} बार`,
    q: 'यह दवा कब लेनी है? सभी समय चुनें।',
    fq: 'खाने से पहले या बाद में?',
    yes: 'बहुत बढ़िया!',
    no: 'आइए इसे साथ में दोहराएँ।',
    say: (m: Med, t: string, f: string) =>
      `${m.name} ${m.strength}: ${m.dose} गोली, ${t}, ${f}, ${m.duration} दिन तक।`,
  },
  ta: {
    label: 'தமிழ்',
    code: 'ta-IN',
    times: ['காலை', 'மதியம்', 'மாலை', 'இரவு'],
    food: { before: 'உணவுக்கு முன்', after: 'உணவுக்குப் பின்', with: 'உணவுடன்', any: 'எப்போது வேண்டுமானாலும்' },
    unit: { tablet: 'மாத்திரை', capsule: 'கேப்ஸ்யூல்', ml: 'மி.லி', drops: 'சொட்டு', other: 'அளவு' },
    days: (n: string) => `${n} நாட்கள்`,
    sos: 'தேவைப்படும்போது மட்டும்',
    max: (n: number) => `ஒரு நாளில் அதிகபட்சம் ${n} முறை`,
    q: 'இதை எப்போது எடுக்க வேண்டும்? எல்லா நேரங்களையும் தொடுங்கள்.',
    fq: 'உணவுக்கு முன்பா, பின்பா?',
    yes: 'அருமை!',
    no: 'மீண்டும் சேர்ந்து பார்ப்போம்.',
    say: (m: Med, t: string, f: string) =>
      `${m.name} ${m.strength}: ${m.dose} மாத்திரை, ${t}, ${f}, ${m.duration} நாட்கள்.`,
  },
}

// Read-back / voice sentence, built only from the approved values (never from reader text).
// Templates need a native-speaker review before real use (plan: reviewed templates only).
export const sentence = (m: Med, l: Lang): string => {
  const T = L[l]
  const unitKey = (m.unit && m.unit in T.unit ? m.unit : m.unit ? 'other' : 'tablet') as keyof typeof T.unit
  const unit = T.unit[unitKey]
  const fmt = (q: number) => (q === 0.5 ? '½' : q === 0.25 ? '¼' : String(q))
  const food = T.food[m.food as keyof typeof T.food] ?? ''
  const name = `${m.name}${m.strength ? ' ' + m.strength : ''}`
  if (m.asNeeded) {
    const max = m.maxPerDay ? `, ${T.max(m.maxPerDay)}` : ''
    // The schema has no amount for as-needed medicines, so never invent one; say it only if the sample data has it.
    const amount = m.dose && !m.live ? `${m.dose} ${unit}, ` : ''
    return `${name}: ${amount}${T.sos}${max}${food ? ', ' + food : ''}.`
  }
  const times = slotsOf(m)
    .map((q, i) => (q > 0 ? `${T.times[i]} ${fmt(q)} ${unit}` : ''))
    .filter(Boolean)
    .join(', ')
  const days = m.duration ? `, ${T.days(m.duration)}` : ''
  return `${name}: ${times}${food ? ', ' + food : ''}${days}.`
}

// Browser speech stands in for ElevenLabs until it is connected
export const speak = (text: string, l: Lang, rate = 1): void => {
  if (!window.speechSynthesis) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = L[l].code
  u.rate = rate
  speechSynthesis.speak(u)
}

export const beep = (f: number, at = 0): void => {
  try {
    const a = new AudioContext()
    const o = a.createOscillator()
    const g = a.createGain()
    o.frequency.value = f
    g.gain.value = 0.06
    o.connect(g).connect(a.destination)
    o.start(a.currentTime + at)
    o.stop(a.currentTime + at + 0.18)
    o.onended = () => a.close()
  } catch {
    // Ignore audio context restriction errors
  }
}

export type PrescriptionStatus = 'Approved' | 'Pending' | 'Review'

export type PrescriptionRecord = {
  id: string
  patient: string
  lang: Lang
  count: number
  date: string
  status: PrescriptionStatus
  adherence: number
  alert: string
  qrCodeId: string
  planUrl: string
  agreement: string
  stickerStatus: 'Ready' | 'Printed' | 'Waiting'
}

const BASE_RECORDS: PrescriptionRecord[] = [
  {
    id: 'RX-1041',
    patient: 'PT-208',
    lang: 'ta',
    count: 2,
    date: '2026-12-13',
    status: 'Approved',
    adherence: 92,
    alert: '',
    qrCodeId: 'DD-QR-RX1041',
    planUrl: 'dawaidost.example/plan/RX-1041',
    agreement: '100% (3/3 readers)',
    stickerStatus: 'Printed',
  },
  {
    id: 'RX-1040',
    patient: 'PT-117',
    lang: 'hi',
    count: 4,
    date: '2026-12-12',
    status: 'Approved',
    adherence: 64,
    alert: 'Two evening doses marked missed (sample alert).',
    qrCodeId: 'DD-QR-RX1040',
    planUrl: 'dawaidost.example/plan/RX-1040',
    agreement: '96% (1 resolved)',
    stickerStatus: 'Printed',
  },
  {
    id: 'RX-1039',
    patient: 'PT-331',
    lang: 'en',
    count: 1,
    date: '2026-12-10',
    status: 'Review',
    adherence: 0,
    alert: '',
    qrCodeId: 'DD-QR-RX1039',
    planUrl: 'dawaidost.example/plan/RX-1039',
    agreement: '80% (1 flagged)',
    stickerStatus: 'Waiting',
  },
]

export function getPrescriptionRecords(
  approved: boolean,
  unresolvedCount = 0,
  medCount = GEMINI.length,
): PrescriptionRecord[] {
  const rx1042Status: PrescriptionStatus =
    approved && unresolvedCount === 0
      ? 'Approved'
      : unresolvedCount > 0
        ? 'Review'
        : 'Pending'

  const rx1042Agreement =
    unresolvedCount > 0
      ? `87% (${unresolvedCount} open)`
      : approved
        ? '100% verified'
        : '100% resolved'

  return [
    {
      id: 'RX-1042',
      patient: 'PT-402',
      lang: 'en',
      count: medCount,
      date: '2026-12-14',
      status: rx1042Status,
      adherence: 0,
      alert: '',
      qrCodeId: 'DD-QR-RX1042',
      planUrl: 'dawaidost.example/plan/RX-1042',
      agreement: rx1042Agreement,
      stickerStatus: rx1042Status === 'Approved' ? 'Ready' : 'Waiting',
    },
    ...BASE_RECORDS,
  ]
}

export type PatientPlan = {
  prescriptionId: string
  patientRef: string
  planId: string
  qrCodeId: string
  planUrl: string
  language: Lang
  approved: boolean
  revision: number
  medicines: Array<
    Med & {
      index: number
      totalTablets: number
      timesActive: [boolean, boolean, boolean, boolean]
      spokenInstruction: string
    }
  >
}

// One prescription -> One complete approved patient plan -> One unique QR code
export function buildPatientPlan(
  prescriptionId: string,
  patientRef: string,
  language: Lang,
  meds: Med[],
  approved: boolean,
  revision: number,
): PatientPlan {
  const cleanId = prescriptionId.replace(/[^A-Z0-9]/gi, '')
  return {
    prescriptionId,
    patientRef,
    planId: `PLAN-${prescriptionId}`,
    qrCodeId: `DD-QR-${cleanId}`,
    planUrl: `https://dawaidost.example/plan/${prescriptionId}`,
    language,
    approved,
    revision,
    medicines: meds.map((m, index) => {
      const parts = slotsOf(m)
      const perDay = parts.reduce((a, b) => a + b, 0)
      const totalTablets = m.asNeeded ? 0 : perDay * (+m.duration || 0)
      return {
        ...m,
        index,
        totalTablets,
        timesActive: [parts[0] > 0, parts[1] > 0, parts[2] > 0, parts[3] > 0],
        spokenInstruction: sentence(m, language),
      }
    }),
  }
}
