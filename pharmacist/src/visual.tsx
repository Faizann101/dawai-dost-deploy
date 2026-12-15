// The ONE icon set (backend/visual/icon_set.json, exported from the patient app's icon components).
// Before approval the pharmacist screens load it from GET /api/visual; an approved plan carries its own
// copy (plan.visual + look.token_svg) and the patient page draws that. No screen draws its own icons.
import { useSyncExternalStore } from 'react'
import { API_BASE } from './api'

export type Look = { colour: string; shape: string; token_svg?: string }
export type VisualSet = {
  version: number
  slots: Record<'morning' | 'afternoon' | 'evening' | 'night', string>
  food: Record<string, string>
  as_needed: string
  quantity: { one: string; many: string }
  looks?: Look[]
}

let shared: VisualSet | null = null
let override: VisualSet | null = null // a plan's stored icons (patient page)
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())

let loading: Promise<void> | null = null
function load() {
  if (shared || loading) return
  loading = fetch(`${API_BASE}/api/visual`)
    .then(r => (r.ok ? r.json() : null))
    .then(v => {
      if (v) {
        shared = v
        emit()
      }
    })
    .catch(() => {})
    .finally(() => {
      loading = null
    })
}

/** Use a plan's stored icon set (approved plan) instead of the shared one. */
export function setPlanVisual(v: VisualSet | null | undefined) {
  if ((v ?? null) !== override) {
    override = v ?? null
    queueMicrotask(emit)
  }
}

export function useVisual(): VisualSet | null {
  return useSyncExternalStore(
    cb => {
      subs.add(cb)
      load()
      return () => subs.delete(cb)
    },
    () => override ?? shared,
  )
}

export function tokenSvg(v: VisualSet | null, colour: string, shape: string): string | null {
  const l = v?.looks?.find(x => x.shape === shape && x.colour.toLowerCase() === (colour || '').toLowerCase())
  return l?.token_svg ?? null
}

export function PlanIcon({ svg, size = 24, style, label }: { svg: string | null | undefined; size?: number; style?: React.CSSProperties; label?: string }) {
  if (!svg) return <span aria-hidden="true" style={{ display: 'inline-block', width: size, height: size }} />
  return (
    <img
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
      width={size}
      height={size}
      alt={label ?? ''}
      aria-hidden={label ? undefined : true}
      draggable={false}
      style={{ display: 'inline-block', flex: 'none', verticalAlign: 'middle', ...style }}
    />
  )
}
