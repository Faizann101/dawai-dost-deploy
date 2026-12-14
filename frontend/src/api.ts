// Dawai Dost backend client. The backend is run_api.py (Flask).
// Base URL: VITE_API_BASE if set. During development (vite on port 5173) the API is the same
// host on port 5000, so a phone on the same Wi-Fi also reaches it. When deployed, the backend
// serves this website itself, so the API is on the same address ('').

export const API_BASE: string =
  (import.meta as any).env?.VITE_API_BASE ??
  (window.location.port === '5173' ? `${window.location.protocol}//${window.location.hostname}:5000` : '')

export type Slot = 'morning' | 'afternoon' | 'evening' | 'night'
export const SLOTS: Slot[] = ['morning', 'afternoon', 'evening', 'night']

export const FIELD_IDS = [
  'medicine_name', 'form', 'dosage.morning', 'dosage.afternoon', 'dosage.evening', 'dosage.night',
  'dose_unit', 'food_relation', 'duration_days', 'as_needed', 'max_per_day',
] as const
export type FieldId = (typeof FIELD_IDS)[number]

export type Box = { ymin: number; xmin: number; ymax: number; xmax: number }

export type FieldCheck = {
  field: FieldId
  status: 'agree' | 'flag' | 'incomplete'
  value: unknown
  votes: Record<string, unknown>          // gemini_run1..3, adaption, rules_parser
  reasons: string[]
  evidence: Box | null
  evidence_from: string | null
}

export type LineCheck = {
  line_index: number
  status: 'green' | 'red' | 'incomplete'
  line_reasons: string[]
  reader_notes: Record<string, { reason_codes: string[]; reason_text: string | null }>
  source_lines: Record<string, string | null>
  present: string[]
  fields: FieldCheck[]
}

export type Decision = {
  line_index: number
  field: FieldId
  value: unknown
  chosen_from: string | null
}

export type ApprovedMedicine = {
  line_index: number
  medicine_name: string
  form: string
  dose_unit: string
  dosage: Record<Slot, number | null>
  food_relation: string
  duration_days: number
  as_needed: boolean
  max_per_day: number | null
}

export type ReviewState = {
  review_id: string
  mode?: string
  gate: {
    prescription_id: string
    all_green: boolean
    flagged_fields: number
    incomplete_fields: number
    reduced_gate: boolean
    precomputed_readers: string[]
    readers: Record<string, any>
    lines: LineCheck[]
  }
  pending_fields: { line_index: number; field: FieldId }[]
  pending_acknowledgements: number[]
  decisions: Decision[]
  removed_lines: Record<string, string>
  problems: string[]
  can_approve: boolean
  approved: boolean
  plan_id: string | null
  approved_plan: null | { plan_id: string; language: string; approved_at: string; medicines: ApprovedMedicine[] }
  languages: string[]
}

export type PatientPlanApi = {
  plan_id: string
  language: string
  start: string
  medicines: {
    look: { colour: string; shape: string }
    form: string
    dose_unit: string
    dosage: Record<Slot, number | null>
    as_needed: boolean
    max_per_day: number | null
    food_relation: string
    duration_days: number
    audio_key: string
  }[]
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(API_BASE + path, init)
  } catch {
    throw new Error(`Cannot reach the Dawai Dost server at ${API_BASE}. Is run_api.py running?`)
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((body as any).error || `Server error ${res.status}`)
  return body as T
}

const post = <T,>(path: string, json: unknown) =>
  call<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) })

export const api = {
  upload: (file: Blob, name = 'prescription.png', withoutAdaption = false) => {
    const fd = new FormData()
    fd.append('image', file, name)
    return call<ReviewState>(`/api/prescriptions${withoutAdaption ? '?without_adaption=1' : ''}`, {
      method: 'POST',
      body: fd,
    })
  },
  demoImage: async (n: 1 | 2 | 3): Promise<Blob> => {
    const r = await fetch(`${API_BASE}/api/demo/demo_${n}`)
    if (!r.ok) throw new Error('Could not load the sample prescription')
    return r.blob()
  },
  adaption: () => call<{ live_configured: boolean; reachable: boolean }>('/api/adaption'),
  get: (id: string) => call<ReviewState>(`/api/prescriptions/${id}`),
  imageUrl: (id: string) => `${API_BASE}/api/prescriptions/${id}/image`,
  decide: (id: string, line_index: number, field: FieldId, choice: { value?: unknown; use_reader?: string; note?: string }) =>
    post<ReviewState>(`/api/prescriptions/${id}/decide`, { line_index, field, ...choice }),
  acknowledge: (id: string, line_index: number) =>
    post<ReviewState>(`/api/prescriptions/${id}/acknowledge`, { line_index }),
  remove: (id: string, line_index: number, reason: string) =>
    post<ReviewState>(`/api/prescriptions/${id}/remove`, { line_index, reason }),
  approve: (id: string, pharmacist_id: string, language: string) =>
    post<{ plan_id: string; review: ReviewState }>(`/api/prescriptions/${id}/approve`, { pharmacist_id, language }),
  plan: (planId: string) => call<PatientPlanApi>(`/api/plans/${encodeURIComponent(planId)}`),
}

/** The link a QR sticker opens: this site's patient page for the plan. */
export const patientUrl = (planId: string) => {
  const base = (import.meta as any).env?.VITE_PUBLIC_URL || `${window.location.origin}${window.location.pathname}`
  return `${base}#/p/${planId}`
}
