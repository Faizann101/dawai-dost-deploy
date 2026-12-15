import React from 'react'
import { PlanIcon, tokenSvg, useVisual } from './visual'
import QRCode from 'qrcode'

export type NavKey =
  | 'overview'
  | 'new'
  | 'verify'
  | 'approve'
  | 'voice'
  | 'stickers'
  | 'mission'
  | 'plans'
  | 'history'
  | 'analytics'
  | 'settings'

export function NavIcon({ name, size = 17 }: { name: NavKey; size?: number }) {
  const p = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  }
  switch (name) {
    case 'overview':
      return (
        <svg {...p}>
          <rect x="3" y="3" width="8" height="9" rx="2" />
          <rect x="13" y="3" width="8" height="5" rx="2" />
          <rect x="13" y="10" width="8" height="11" rx="2" />
          <rect x="3" y="14" width="8" height="7" rx="2" />
        </svg>
      )
    case 'new':
      return (
        <svg {...p}>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5" />
          <path d="M12 11v6" />
          <path d="M9 14h6" />
        </svg>
      )
    case 'verify':
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      )
    case 'approve':
      return (
        <svg {...p}>
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      )
    case 'voice':
      return (
        <svg {...p}>
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M19 5a10 10 0 0 1 0 14" />
        </svg>
      )
    case 'stickers':
      return (
        <svg {...p}>
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <path d="M14 14h3v3h-3z" />
          <path d="M19 14h2v2" />
          <path d="M14 20h7v-3" />
        </svg>
      )
    case 'mission':
      return (
        <svg {...p}>
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      )
    case 'plans':
      return (
        <svg {...p}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      )
    case 'history':
      return (
        <svg {...p}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      )
    case 'analytics':
      return (
        <svg {...p}>
          <path d="M3 3v18h18" />
          <path d="M7 16v-4" />
          <path d="M12 16V8" />
          <path d="M17 16v-7" />
        </svg>
      )
    case 'settings':
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      )
  }
}

// Patient-facing zero-visible-text visual symbol primitives
// Shared across approved patient plan generation and Sticker Studio


export function MedicineToken({
  color,
  shape,
  size = 34,
  svg,
}: {
  color: string
  shape: string
  size?: number
  svg?: string // a look's stored token (approved plan); else looked up in the shared icon set
}) {
  const v = useVisual()
  return <PlanIcon svg={svg ?? tokenSvg(v, color, shape)} size={size} />
}

const SLOT_KEYS = ['morning', 'afternoon', 'evening', 'night'] as const

export function TimeOfDaySymbol({
  slot,
  active,
  size = 18,
}: {
  slot: 0 | 1 | 2 | 3 // morning, afternoon, evening, night
  active: boolean
  size?: number
}) {
  const v = useVisual()
  return <PlanIcon svg={v?.slots[SLOT_KEYS[slot]]} size={size} style={active ? undefined : { opacity: 0.28, filter: 'grayscale(1)' }} />
}

export function FoodRelationSymbol({
  food,
  size = 20,
}: {
  food: 'before' | 'after' | 'with' | string
  size?: number
}) {
  const v = useVisual()
  const key = food.endsWith('_food') ? food : `${food}_food`
  if (v && !v.food[key]) return null // "any time": no food icon, same as the patient screens
  return <PlanIcon svg={v?.food[key]} size={size} />
}

export function WhenNeededSymbol({ size = 24 }: { size?: number }) {
  const v = useVisual()
  return <PlanIcon svg={v?.as_needed} size={size} />
}

export function QuantityDots({ count, color }: { count: number; color: string }) {
  const n = Math.max(0, Math.min(6, count))
  if (!n) return <span className="dd-dots-empty">—</span>
  return (
    <span className="dd-qty-dots" aria-hidden="true">
      {Array.from({ length: n }, (_, idx) => (
        <span
          key={idx}
          className="dd-qty-dot"
          style={{
            backgroundColor: color === '#F0E7DA' ? '#10272A' : color || '#10272A',
          }}
        />
      ))}
    </span>
  )
}

// Deterministic simulated 25x25 prescription-level QR graphic.
// Always keyed to prescriptionId so every sticker in a prescription shares the exact same code.
function buildQrMatrix(rxId: string): boolean[][] {
  const N = 25
  const grid = Array.from({ length: N }, () => Array<boolean>(N).fill(false))
  const reserved = Array.from({ length: N }, () => Array<boolean>(N).fill(false))

  const placeFinder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r
        const cc = c0 + c
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue
        reserved[rr][cc] = true
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          grid[rr][cc] = false
        } else {
          const border = r === 0 || r === 6 || c === 0 || c === 6
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4
          grid[rr][cc] = border || inner
        }
      }
    }
  }

  placeFinder(0, 0)
  placeFinder(0, N - 7)
  placeFinder(N - 7, 0)

  // Alignment pattern at (16, 16)
  for (let r = 16; r <= 20; r++) {
    for (let c = 16; c <= 20; c++) {
      reserved[r][c] = true
      const outer = r === 16 || r === 20 || c === 16 || c === 20
      const center = r === 18 && c === 18
      grid[r][c] = outer || center
    }
  }

  // Timing patterns
  for (let i = 8; i < N - 8; i++) {
    reserved[6][i] = true
    grid[6][i] = i % 2 === 0
    reserved[i][6] = true
    grid[i][6] = i % 2 === 0
  }

  let hash = 2166136261
  for (let i = 0; i < rxId.length; i++) {
    hash ^= rxId.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (reserved[r][c]) continue
      const mix = Math.imul(hash ^ (r * 31 + c * 17), 2246822519) >>> 0
      grid[r][c] = (mix & 3) === 0 || ((mix >> 4) & 3) === 1
    }
  }

  return grid
}

/** A real, scannable QR code (error correction H, survives scuffs). */
export function RealQR({ text, className, size = 240 }: { text: string; className?: string; size?: number }) {
  const [src, setSrc] = React.useState('')
  React.useEffect(() => {
    let live = true
    QRCode.toDataURL(text, { errorCorrectionLevel: 'H', margin: 1, width: size })
      .then((u: string) => live && setSrc(u))
      .catch(() => live && setSrc(''))
    return () => {
      live = false
    }
  }, [text, size])
  return src ? <img src={src} className={className} alt="" aria-hidden="true" style={{ width: '100%', height: 'auto', display: 'block' }} /> : null
}

export function PrescriptionQR({
  prescriptionId,
  className,
  url,
}: {
  prescriptionId: string
  className?: string
  url?: string // when set (approved plan), draw a real scannable QR for this link
}) {
  const matrix = React.useMemo(() => buildQrMatrix(prescriptionId), [prescriptionId])
  if (url) return <RealQR text={url} className={className} />
  return (
    <svg
      viewBox="-2 -2 29 29"
      className={className}
      role="img"
      aria-label={`Simulated prescription QR code for ${prescriptionId}`}
    >
      <rect x="-2" y="-2" width="29" height="29" fill="#FFFFFF" rx="1.5" />
      {matrix.map((row, r) =>
        row.map((on, c) =>
          on ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#10272A" /> : null,
        ),
      )}
    </svg>
  )
}
