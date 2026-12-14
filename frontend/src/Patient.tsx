// Patient plan page, opened from the QR sticker: #/p/<planId>
// ZERO VISIBLE TEXT: no letters, no numerals. Shapes, colours, icons, dots and voice only.
// (aria-labels are for screen readers and are not rendered.)
import { useEffect, useState } from 'react'
import { api, PatientPlanApi, SLOTS } from './api'
import { L, Lang, Med, sentence, speak } from './data'
import { FoodRelationSymbol, MedicineToken, TimeOfDaySymbol } from './symbols'

const MED_WORD: Record<string, string> = { en: 'Medicine', hi: 'दवा', ta: 'மருந்து' }

function Dots({ n, color, outline = false, size = 18 }: { n: number; color: string; outline?: boolean; size?: number }) {
  const whole = Math.floor(n)
  const half = n - whole >= 0.5
  return (
    <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }} aria-hidden="true">
      {Array.from({ length: whole }, (_, i) => (
        <span key={i} style={{ width: size, height: size, borderRadius: '50%', background: outline ? 'transparent' : color, border: `3px solid ${color}` }} />
      ))}
      {half && (
        <span style={{ width: size, height: size, borderRadius: '50%', border: `3px solid ${color}`, background: `linear-gradient(90deg, ${color} 50%, transparent 50%)` }} />
      )}
    </span>
  )
}

/** Liquids: one spoon per 5 ml. */
function Spoon({ color }: { color: string }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
      <ellipse cx="8" cy="8" rx="5.5" ry="4.2" fill={color} stroke="#10272A" strokeWidth="1.5" />
      <path d="M12.5 10.5l8 8" stroke="#10272A" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

/** "Only when needed": the pill inside a dashed ring. */
function WhenNeeded() {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="#10272A" strokeWidth="1.6" strokeDasharray="3 2.4" />
      <rect x="6.5" y="9" width="11" height="6" rx="3" fill="#FF967B" stroke="#10272A" strokeWidth="1.4" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#10272A" />
      <path d="M9.5 7.5v9l7-4.5z" fill="#F0E7DA" />
    </svg>
  )
}

function Status({ kind }: { kind: 'loading' | 'error' }) {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F7F2EA' }} aria-label={kind === 'loading' ? 'Loading' : 'Plan not found. Please contact your pharmacist.'}>
      {kind === 'loading' ? (
        <svg width="56" height="56" viewBox="0 0 24 24" aria-hidden="true" style={{ animation: 'spin 1s linear infinite' }}>
          <circle cx="12" cy="12" r="9" fill="none" stroke="#10272A" strokeWidth="2.4" strokeDasharray="40 20" />
        </svg>
      ) : (
        <svg width="72" height="72" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#FF967B" stroke="#10272A" strokeWidth="1.6" />
          <path d="M12 6.5v7M12 16.5v.5" stroke="#10272A" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      )}
      <style>{'@keyframes spin{to{transform:rotate(360deg)}}'}</style>
    </div>
  )
}

export default function PatientPage({ planId }: { planId: string }) {
  const [plan, setPlan] = useState<PatientPlanApi | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    api.plan(planId).then(setPlan).catch(() => setFailed(true))
    return () => window.speechSynthesis?.cancel()
  }, [planId])

  if (failed) return <Status kind="error" />
  if (!plan) return <Status kind="loading" />

  const lang = (plan.language in L ? plan.language : 'en') as Lang
  const elapsed = Math.max(0, Math.floor((Date.now() - new Date(plan.start).getTime()) / 86400000))

  return (
    <div style={{ minHeight: '100vh', background: '#F7F2EA', padding: '18px 14px 40px', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: 520, margin: '0 auto', display: 'grid', gap: 16 }}>
        {plan.medicines.map((m, i) => {
          const asMed: Med = {
            name: `${MED_WORD[lang] ?? 'Medicine'} ${i + 1}`,
            strength: '',
            dose: '',
            live: true,
            frequency: '',
            food: (m.food_relation || '').replace('_food', ''),
            duration: m.duration_days ? String(m.duration_days) : '',
            color: m.look.colour,
            shape: m.look.shape,
            slots: SLOTS.map(s => m.dosage[s] ?? 0),
            unit: m.dose_unit,
            asNeeded: m.as_needed,
            maxPerDay: m.max_per_day,
          }
          const liquid = m.dose_unit === 'ml'
          const left = Math.max(0, (m.duration_days || 0) - elapsed)
          const food = asMed.food
          return (
            <section key={m.audio_key} aria-label={sentence(asMed, lang)}
              style={{ background: '#fff', borderRadius: 22, padding: 18, border: `5px solid ${m.look.colour}`, boxShadow: '0 4px 14px rgba(16,39,42,0.08)', display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <MedicineToken color={m.look.colour} shape={m.look.shape} size={64} />
                <button onClick={() => speak(sentence(asMed, lang), lang, 0.9)} aria-label="Play"
                  style={{ background: 'none', border: 'none', padding: 6, cursor: 'pointer' }}>
                  <PlayIcon />
                </button>
              </div>

              {m.as_needed ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <WhenNeeded />
                  {m.max_per_day ? <Dots n={m.max_per_day} color="#10272A" outline size={14} /> : null}
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {SLOTS.map((s, k) => {
                    const q = m.dosage[s] ?? 0
                    if (!q) return null
                    return (
                      <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '8px 10px', borderRadius: 14, background: '#F7F2EA' }}>
                        <TimeOfDaySymbol slot={k as 0 | 1 | 2 | 3} active size={40} />
                        {liquid ? (
                          <span style={{ display: 'inline-flex', gap: 4 }}>
                            {Array.from({ length: Math.max(1, Math.round(q / 5)) }, (_, j) => <Spoon key={j} color={m.look.colour} />)}
                          </span>
                        ) : (
                          <Dots n={q} color={m.look.colour} size={22} />
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {(food === 'before' || food === 'after') && (
                <div><FoodRelationSymbol food={food} size={40} /></div>
              )}
              {food === 'with' && (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }} aria-hidden="true">
                  <FoodRelationSymbol food="after" size={40} />
                </div>
              )}

              {m.duration_days > 0 && !m.as_needed && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }} aria-hidden="true">
                  {Array.from({ length: Math.min(m.duration_days, 60) }, (_, d) => (
                    <span key={d} style={{ width: 12, height: 12, borderRadius: '50%', background: d < left ? m.look.colour : 'transparent', border: `2px solid ${m.look.colour}` }} />
                  ))}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
