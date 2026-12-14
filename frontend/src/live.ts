// Bridges the backend review (three readers, agreement gate) and the screens' Med format.
import type { ApprovedMedicine, FieldCheck, FieldId, LineCheck, ReviewState, Slot } from './api'
import { SLOTS } from './api'
import type { Med } from './data'

// Same colour + shape per medicine as the backend's patient plan (MEDICINE_LOOKS), by position.
export const LOOKS = [
  { color: '#D55E00', shape: 'circle' }, { color: '#0072B2', shape: 'square' },
  { color: '#009E73', shape: 'triangle' }, { color: '#CC79A7', shape: 'diamond' },
  { color: '#E69F00', shape: 'hexagon' }, { color: '#56B4E9', shape: 'star' },
  { color: '#000000', shape: 'cross' }, { color: '#F0E442', shape: 'heart' },
]

export const READER_LABEL: Record<string, string> = {
  gemini: 'Gemini Vision', adaption: 'Adaption model', rules_parser: 'Rules parser',
}

export const FIELD_LABEL: Record<FieldId, string> = {
  medicine_name: 'Medicine name',
  form: 'Form',
  'dosage.morning': 'Morning dose',
  'dosage.afternoon': 'Afternoon dose',
  'dosage.evening': 'Evening dose',
  'dosage.night': 'Night dose',
  dose_unit: 'Dose unit',
  food_relation: 'Food',
  duration_days: 'Duration (days)',
  as_needed: 'Only when needed (SOS)',
  max_per_day: 'Max per day',
}

/** Allowed values for the pharmacist's dropdowns. null = free entry. */
export const CHOICES: Partial<Record<FieldId, string[]>> = {
  form: ['tablet', 'capsule', 'syrup', 'drops', 'ointment', 'injection', 'inhaler', 'other'],
  dose_unit: ['tablet', 'capsule', 'ml', 'drops', 'puff', 'application', 'unit'],
  food_relation: ['before_food', 'after_food', 'with_food', 'any'],
  as_needed: ['false', 'true'],
}

/** Turn what the pharmacist typed into the value type the backend expects. */
export function parseValue(field: FieldId, raw: string): unknown {
  const t = raw.trim()
  if (field === 'medicine_name' || field === 'form' || field === 'dose_unit' || field === 'food_relation') return t
  if (field === 'as_needed') return t === 'true'
  if (t === '') return null
  if (field === 'duration_days') return Math.round(Number(t))
  if (t === '½') return 0.5
  if (t === '¼') return 0.25
  return Number(t)
}

export const show = (v: unknown): string => {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'boolean') return v ? 'yes' : 'no'
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(+v.toFixed(2))
  return String(v).replace('_food', ' food').replace('_', ' ')
}

const same = (a: unknown, b: unknown) =>
  (a === null && b === null) || (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : a === b)

/** One value per reader. Gemini counts once: its runs' value if they agree, else "varies". */
export function readerVotes(fc: FieldCheck): { reader: string; value: unknown; varies?: unknown[]; useReader?: string }[] {
  const out: { reader: string; value: unknown; varies?: unknown[]; useReader?: string }[] = []
  const runs = Object.keys(fc.votes).filter(k => k.startsWith('gemini_run'))
  if (runs.length) {
    const vals = runs.map(r => fc.votes[r])
    const allSame = vals.every(v => same(v, vals[0]))
    out.push(allSame ? { reader: 'gemini', value: vals[0], useReader: runs[0] } : { reader: 'gemini', value: undefined, varies: vals })
  }
  for (const r of ['adaption', 'rules_parser']) if (r in fc.votes) out.push({ reader: r, value: fc.votes[r], useReader: r })
  return out
}

/** Readers that are not available for this line show as missing rather than as a null vote. */
export function presentReaders(line: LineCheck): Set<string> {
  const s = new Set<string>()
  for (const l of line.present) s.add(l.startsWith('gemini') ? 'gemini' : l)
  return s
}

export function decisionFor(review: ReviewState, line: number, field: FieldId) {
  return review.decisions.find(d => d.line_index === line && d.field === field)
}

/** Best current value for display: pharmacist decision, else agreed value, else a reader's reading. */
export function currentValue(review: ReviewState, line: LineCheck, field: FieldId): unknown {
  const d = decisionFor(review, line.line_index, field)
  if (d) return d.value
  const fc = line.fields.find(f => f.field === field)!
  if (fc.status === 'agree') return fc.value
  for (const r of ['rules_parser', 'gemini_run1', 'gemini_run2', 'gemini_run3', 'adaption']) {
    const v = fc.votes[r]
    if (v !== null && v !== undefined) return v
  }
  return null
}

export const isPending = (review: ReviewState, line: number, field: FieldId) =>
  review.pending_fields.some(p => p.line_index === line && p.field === field)

export const openCount = (review: ReviewState | null) =>
  review ? review.pending_fields.length + review.pending_acknowledgements.length : 0

function toMed(
  index: number,
  lineIndex: number,
  name: string,
  form: string,
  unit: string,
  slots: (number | null)[],
  food: string,
  days: number | null,
  asNeeded: boolean,
  maxPerDay: number | null,
): Med {
  const look = LOOKS[index % LOOKS.length]
  const nums = slots.map(v => (typeof v === 'number' ? v : 0))
  const firstDose = nums.find(v => v > 0)
  return {
    name: name || 'Unnamed medicine',
    strength: '',
    dose: asNeeded ? '' : firstDose ? String(firstDose) : '',
    frequency: asNeeded ? 'SOS' : nums.join('-'),
    food: food ? food.replace('_food', '') : '',
    duration: days ? String(days) : '',
    color: look.color,
    shape: look.shape,
    lineIndex,
    slots: nums,
    unit: unit || form || 'tablet',
    asNeeded,
    maxPerDay,
    live: true,
  }
}

/** The screens' medicine list: the approved plan once approved, else the current working values. */
export function medsFromReview(review: ReviewState): Med[] {
  if (review.approved_plan) {
    return review.approved_plan.medicines.map((m: ApprovedMedicine, i) =>
      toMed(i, m.line_index, m.medicine_name, m.form, m.dose_unit,
        SLOTS.map((s: Slot) => m.dosage[s]), m.food_relation, m.duration_days, m.as_needed, m.max_per_day))
  }
  const removed = new Set(Object.keys(review.removed_lines).map(Number))
  return review.gate.lines
    .filter(l => !removed.has(l.line_index))
    .map((l, i) => {
      const v = (f: FieldId) => currentValue(review, l, f)
      return toMed(i, l.line_index, String(v('medicine_name') ?? ''), String(v('form') ?? ''),
        String(v('dose_unit') ?? ''), SLOTS.map(s => v(`dosage.${s}` as FieldId) as number | null),
        String(v('food_relation') ?? ''), (v('duration_days') as number | null) ?? null,
        v('as_needed') === true, (v('max_per_day') as number | null) ?? null)
    })
}
