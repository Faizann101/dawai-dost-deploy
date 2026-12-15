import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence, animate } from 'framer-motion'
import {
  ADAPTION,
  GEMINI,
  RULES,
  LINES,
  FIELDS,
  L,
  Lang,
  sentence,
  speak,
  fieldDiffers,
  DISCREPANCY_FLAGS,
  countUnresolved,
  getPrescriptionRecords,
  slotsOf,
} from './data'
import type { Store } from './main'
import { api, FIELD_IDS, FieldId, LineCheck, ReviewState, VoiceProblem, VoiceScript, VoiceStatus, lastVoiceProblem, playVoice, stopVoice, pauseVoice, resumeVoice, voiceProblemLabel } from './api'
import {
  CHOICES, FIELD_LABEL, READER_LABEL, currentValue, decisionFor, isPending, parseValue,
  presentReaders, readerVotes, show, medsFromReview,
} from './live'
import { FoodRelationSymbol, MedicineToken, RealQR, TimeOfDaySymbol, WhenNeededSymbol } from './symbols'

function Count({ to }: { to: number }) {
  const [n, set] = useState(0)
  useEffect(() => {
    const c = animate(0, to, { duration: 0.85, onUpdate: v => set(Math.round(v)) })
    return () => c.stop()
  }, [to])
  return <strong className="kpi-value">{n}</strong>
}

const WEEK_DATA = [
  { day: 'Mon', full: 'Monday', count: 5 },
  { day: 'Tue', full: 'Tuesday', count: 9 },
  { day: 'Wed', full: 'Wednesday', count: 7 },
  { day: 'Thu', full: 'Thursday', count: 11 },
  { day: 'Fri', full: 'Friday', count: 6 },
  { day: 'Sat', full: 'Saturday', count: 8 },
  { day: 'Sun', full: 'Sunday', count: 2 },
]

export function Overview({
  meds,
  resolved,
  approved,
  notify,
}: Store & { notify: boolean }) {
  const unresolved = countUnresolved(resolved)
  const rows = getPrescriptionRecords(approved, unresolved, meds.length)

  const stats: Array<{
    label: string
    value: number
    tone: 'teal' | 'mint' | 'coral' | 'amber'
    meta: string
  }> = [
    { label: 'Processed', value: 48, tone: 'teal', meta: '7-day clinical intake' },
    {
      label: 'Verified',
      value: 41 + +approved,
      tone: 'mint',
      meta: approved ? 'Includes RX-1042' : 'Three-reader checked',
    },
    {
      label: 'Manual review',
      value: 7,
      tone: 'coral',
      meta: 'Discrepancies flagged',
    },
    {
      label: 'Pending approval',
      value: 4 - +approved,
      tone: 'amber',
      meta: approved ? 'Awaiting sign-off' : 'Includes RX-1042',
    },
    {
      label: 'Plans generated',
      value: 41 + +approved,
      tone: 'mint',
      meta: '1 QR per prescription',
    },
    {
      label: 'Active plans',
      value: 29,
      tone: 'teal',
      meta: 'Patients currently active',
    },
  ]

  const maxWeek = 12

  return (
    <>
      <div className="overview-intro">
        <span>
          {new Date().toLocaleDateString('en-IN', { dateStyle: 'full' })} · Illustrative clinical workspace figures
        </span>
        <Link className="btn btn-primary" to="/new">
          + New prescription
        </Link>
      </div>

      {notify && (
        <section className="dark attention-strip" aria-label="Prescription attention notice">
          <div className="attention-strip-main">
            <span
              className={`attention-badge ${approved ? 'ready' : ''}`}
              aria-hidden="true"
            >
              {approved ? '✓' : unresolved > 0 ? '⚑' : '◷'}
            </span>
            <div>
              <p className="eyebrow">
                {approved
                  ? 'Active prescription approved'
                  : unresolved > 0
                    ? 'Needs attention · Reader disagreement'
                    : 'Ready for pharmacist sign-off'}
              </p>
              <h2>
                {approved
                  ? 'RX-1042 approved — prescription plan & QR unlocked'
                  : unresolved > 0
                    ? `RX-1042: three readers disagree on ${unresolved} ${unresolved === 1 ? 'field' : 'fields'}`
                    : 'RX-1042: discrepancies resolved, awaiting final read-back'}
              </h2>
              <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                {approved
                  ? `Patient PT-402 has one unified plan covering ${meds.length} medicines under single QR code DD-QR-RX1042.`
                  : unresolved > 0
                    ? 'A pharmacist must review and confirm every flagged field before a patient plan or QR sticker can be created.'
                    : 'Verify the spoken instruction summary and confirm approval to generate the patient plan and stickers.'}
              </p>
            </div>
          </div>
          <div className="attention-actions">
            {approved ? (
              <Link className="btn btn-mint" to="/stickers">
                Open Sticker Studio
              </Link>
            ) : unresolved > 0 ? (
              <Link className="btn btn-mint" to="/verify">
                Review discrepancies
              </Link>
            ) : (
              <Link className="btn btn-mint" to="/approve">
                Complete approval
              </Link>
            )}
            <Link className="btn btn-ghost" to="/new">
              Upload prescription
            </Link>
          </div>
        </section>
      )}

      <div className="kpi-grid">
        {stats.map(item => (
          <motion.div
            whileHover={{ y: -2 }}
            className={`kpi-tile tone-${item.tone}`}
            key={item.label}
          >
            <div className="kpi-top">
              <span className="kpi-label">{item.label}</span>
              <span className="kpi-dot" aria-hidden="true" />
            </div>
            <Count to={item.value} />
            <span className="kpi-meta">{item.meta}</span>
          </motion.div>
        ))}
      </div>

      <div className="overview-two-col">
        <section className="card" style={{ marginBottom: 0 }}>
          <div className="card-head">
            <div>
              <p className="eyebrow">Throughput</p>
              <h2>Processing this week</h2>
              <p>48 prescriptions processed · Peak Thursday (11)</p>
            </div>
            <span className="status-badge neutral">Mon – Sun</span>
          </div>

          <div className="chart-wrap">
            <div className="chart-plot" role="img" aria-label="Weekly prescription processing bar chart">
              <div className="chart-yaxis" aria-hidden="true">
                <span>12</span>
                <span>8</span>
                <span>4</span>
                <span>0</span>
              </div>
              <div className="chart-bars-area">
                <div className="chart-gridline" style={{ bottom: '100%' }} />
                <div className="chart-gridline" style={{ bottom: '66.667%' }} />
                <div className="chart-gridline" style={{ bottom: '33.333%' }} />
                {WEEK_DATA.map((d, idx) => (
                  <div className="chart-col" key={d.day} title={`${d.full}: ${d.count} prescriptions`}>
                    <motion.div
                      className={`chart-bar ${d.count >= 9 ? 'accent' : ''}`}
                      initial={{ height: 0 }}
                      animate={{ height: `${Math.round((d.count / maxWeek) * 100)}%` }}
                      transition={{ duration: 0.45, delay: idx * 0.04 }}
                    >
                      <span className="chart-val">{d.count}</span>
                    </motion.div>
                    <span className="chart-xlabel">{d.day}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="card" style={{ marginBottom: 0 }}>
          <div className="card-head">
            <div>
              <p className="eyebrow">Three-reader gate</p>
              <h2>Verification agreement & activity</h2>
              <p>Gemini Vision, Adaption Model & Rules Parser</p>
            </div>
          </div>

          <div className="agreement-list">
            <div className="agreement-row">
              <div className="agreement-row-top">
                <span>Unanimous reader agreement</span>
                <strong>86%</strong>
              </div>
              <div className="progress-track">
                <div className="progress-fill mint" style={{ width: '86%' }} />
              </div>
            </div>

            <div className="agreement-row">
              <div className="agreement-row-top">
                <span>Flagged for pharmacist review</span>
                <strong>14%</strong>
              </div>
              <div className="progress-track">
                <div className="progress-fill coral" style={{ width: '14%' }} />
              </div>
            </div>

            <div className="agreement-row">
              <div className="agreement-row-top">
                <span>RX-1042 resolution progress</span>
                <strong>
                  {DISCREPANCY_FLAGS.length - unresolved}/{DISCREPANCY_FLAGS.length} resolved
                </strong>
              </div>
              <div className="progress-track">
                <div
                  className={`progress-fill ${unresolved === 0 ? 'mint' : 'amber'}`}
                  style={{
                    width: `${Math.round(
                      ((DISCREPANCY_FLAGS.length - unresolved) /
                        Math.max(1, DISCREPANCY_FLAGS.length)) *
                        100,
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="activity-feed" aria-label="Recent activity">
            <div className="activity-item">
              <span className={`activity-dot ${approved ? '' : 'warn'}`} aria-hidden="true" />
              <div>
                <strong>RX-1042 (PT-402)</strong> —{' '}
                {approved
                  ? 'Approved by pharmacist. Single prescription QR active.'
                  : unresolved > 0
                    ? `${unresolved} discrepancies awaiting pharmacist resolution.`
                    : 'Discrepancies resolved. Pending read-back sign-off.'}
              </div>
            </div>
            <div className="activity-item">
              <span className="activity-dot" aria-hidden="true" />
              <div>
                <strong>RX-1041 (PT-208)</strong> — Hindi voice plan &amp; 2 stickers printed (92% adherence).
              </div>
            </div>
            <div className="activity-item">
              <span className="activity-dot warn" aria-hidden="true" />
              <div>
                <strong>RX-1040 (PT-117)</strong> — Caregiver alert: two evening doses missed.
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="card scroll">
        <div className="card-head">
          <div>
            <p className="eyebrow">Queue</p>
            <h2>Recent prescriptions</h2>
            <p>One prescription maps to one verified patient plan and one unique QR code.</p>
          </div>
          <Link className="btn btn-ghost btn-sm" to="/history">
            Full history
          </Link>
        </div>

        <table>
          <thead>
            <tr>
              <th>Prescription</th>
              <th>Patient</th>
              <th>Language</th>
              <th>Medicines</th>
              <th>Date</th>
              <th>Reader agreement</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                <th>{r.id}</th>
                <td className="nowrap">{r.patient}</td>
                <td className="nowrap">{L[r.lang].label}</td>
                <td className="nowrap">{r.count} meds</td>
                <td className="nowrap">{r.date}</td>
                <td className="nowrap">{r.agreement}</td>
                <td className="nowrap">
                  <span
                    className={`status-badge ${
                      r.status === 'Approved'
                        ? 'approved'
                        : r.status === 'Review'
                          ? 'review'
                          : 'pending'
                    }`}
                  >
                    {r.status === 'Approved'
                      ? '✓ Approved'
                      : r.status === 'Review'
                        ? '⚑ Needs review'
                        : '◷ Pending'}
                  </span>
                </td>
                <td className="nowrap">
                  <div className="inline-actions">
                    {r.id === 'RX-1042' ? (
                      approved ? (
                        <Link className="btn btn-sm btn-primary" to="/stickers">
                          Stickers
                        </Link>
                      ) : unresolved > 0 ? (
                        <Link className="btn btn-sm btn-primary" to="/verify">
                          Resolve
                        </Link>
                      ) : (
                        <Link className="btn btn-sm btn-primary" to="/approve">
                          Approve
                        </Link>
                      )
                    ) : (
                      <Link className="btn btn-sm btn-ghost" to="/plans">
                        Inspect
                      </Link>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}

const STAGES = [
  'Image received',
  'Quality check',
  'Gemini Vision',
  'Adaption',
  'Rules Parser',
  'Agreement analysis',
  'Ready for pharmacist review',
]

function IntakeMock() {
  const [img, setImg] = useState('')
  const [step, set] = useState(-1)
  const [warn, setWarn] = useState('')
  const go = useNavigate()

  useEffect(() => {
    if (step < 0 || step >= 6) return
    const t = setTimeout(() => set(step + 1), 650)
    return () => clearTimeout(t)
  }, [step])

  const load = (f?: File) => {
    if (!f?.type.startsWith('image/')) return
    const url = URL.createObjectURL(f)
    setImg(url)
    set(-1)
    const i = new Image()
    i.onload = () => {
      const c = document.createElement('canvas')
      c.width = c.height = 50
      const x = c.getContext('2d')!
      x.drawImage(i, 0, 0, 50, 50)
      const d = x.getImageData(0, 0, 50, 50).data
      let sum = 0
      for (let p = 0; p < d.length; p += 4) sum += (d[p] + d[p + 1] + d[p + 2]) / 3
      setWarn(
        sum / 2500 < 70
          ? '▲ Image looks dark. Retake in brighter light if possible.'
          : '✓ Brightness check passed. Blur analysis is simulated.',
      )
    }
    i.src = url
  }

  return (
    <>
      <label
        className="drop"
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          e.preventDefault()
          load(e.dataTransfer.files[0])
        }}
      >
        <p className="eyebrow">Step 1 · Prescription capture</p>
        <h2 style={{ marginBottom: 8 }}>Drop a prescription image, browse, or use the camera</h2>
        <p className="muted" style={{ margin: '0 0 14px' }}>
          Uploaded prescriptions pass through three independent readers before pharmacist review.
        </p>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={e => load(e.target.files?.[0])}
        />
      </label>

      {img && (
        <div className="card">
          <div className="card-head">
            <div>
              <p className="eyebrow">Captured image</p>
              <h2>Quality preview</h2>
            </div>
            <div className="inline-actions">
              <button className="btn-primary" onClick={() => set(0)}>
                Process (simulated)
              </button>
              <button
                className="btn-ghost"
                onClick={() => {
                  setImg('')
                  set(-1)
                }}
              >
                Remove
              </button>
            </div>
          </div>
          <img src={img} alt="Uploaded prescription" />
          <p style={{ marginTop: 12, fontWeight: 600 }}>{warn}</p>
        </div>
      )}

      {step >= 0 && (
        <div className="card">
          <div className="card-head">
            <div>
              <p className="eyebrow">Three-reader pipeline</p>
              <h2>Extracting &amp; cross-checking fields</h2>
            </div>
            <span className="status-badge neutral">{Math.round((step / 6) * 100)}%</span>
          </div>
          <progress max={6} value={step} />
          <div style={{ marginTop: 14, display: 'grid', gap: 6 }}>
            {STAGES.slice(0, step + 1).map((t, i) => (
              <motion.p
                initial={{ x: -10, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                key={t}
                style={{ margin: 0, fontWeight: i === step && step < 6 ? 700 : 500 }}
              >
                {i < step || step === 6 ? '✓' : '◌'} {t}
              </motion.p>
            ))}
          </div>
          {step === 6 && (
            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--hairline)' }}>
              <p className="muted" style={{ margin: '0 0 10px' }}>
                The interactive demo continues with sample prescription RX-1042 rather than your uploaded image.
              </p>
              <button className="btn-primary" onClick={() => go('/verify')}>
                Open verification
              </button>
            </div>
          )}
        </div>
      )}
    </>
  )
}

function VerifyMock({ meds, setMeds, resolved, resolve }: Store) {
  const [i, setI] = useState(0)
  const [zoom, setZ] = useState(1)
  const [retry, setRetry] = useState('')
  const totalUnresolved = countUnresolved(resolved)

  const edit = (f: typeof FIELDS[number], v: string) =>
    setMeds(meds.map((m, j) => (j === i ? { ...m, [f]: v } : m)))

  return (
    <div className="split">
      <section className="card">
        <div className="card-head">
          <div>
            <p className="eyebrow">Source prescription · RX-1042</p>
            <h2>Original lines</h2>
          </div>
          <div className="inline-actions">
            <button
              className="btn-sm"
              aria-label="Zoom out"
              onClick={() => setZ(Math.max(1, zoom - 0.25))}
            >
              −
            </button>
            <button
              className="btn-sm"
              aria-label="Zoom in"
              onClick={() => setZ(zoom + 0.25)}
            >
              ＋
            </button>
          </div>
        </div>

        <div className="paper">
          <div style={{ zoom }}>
            {LINES.map((l, j) => {
              const medOpen = FIELDS.filter(
                f => fieldDiffers(j, f) && !resolved.includes(`${j}.${f}`),
              ).length
              return (
                <p
                  key={l}
                  className={i === j ? 'hl' : ''}
                  onClick={() => {
                    setI(j)
                    setRetry('')
                  }}
                >
                  ℞ {l.replace('1-1-1', '1-?-1')}{' '}
                  {medOpen > 0 && (
                    <span
                      className="status-badge review"
                      style={{ marginLeft: 8, fontFamily: 'var(--sans)' }}
                    >
                      {medOpen} flagged
                    </span>
                  )}
                </p>
              )
            })}
          </div>
        </div>
        <small className="muted">
          Mock source text. The middle digit on line 1 is smudged. Checks here are simulated, not clinical decision support.
        </small>
      </section>

      <section className="card scroll">
        <div className="card-head">
          <div>
            <p className="eyebrow">Three-reader comparison</p>
            <h2>
              {meds[i].name} {meds[i].strength}
            </h2>
            <p>
              {totalUnresolved === 0
                ? 'All discrepancies resolved across RX-1042.'
                : `${totalUnresolved} unresolved ${totalUnresolved === 1 ? 'discrepancy' : 'discrepancies'} remaining across RX-1042.`}
            </p>
          </div>
          <span className={`status-badge ${totalUnresolved === 0 ? 'approved' : 'review'}`}>
            {totalUnresolved === 0 ? '✓ Ready for read-back' : `⚑ ${totalUnresolved} unresolved`}
          </span>
        </div>

        <table>
          <thead>
            <tr>
              <th>Field</th>
              <th>Gemini Vision</th>
              <th>Adaption Model</th>
              <th>Rules Parser</th>
              <th>Pharmacist value</th>
            </tr>
          </thead>
          <tbody>
            {FIELDS.map(f => {
              const k = `${i}.${f}`
              const d = fieldDiffers(i, f)
              const done = resolved.includes(k)
              const critical = f === 'frequency'
              const pick = (v: string) => {
                edit(f, v)
                if (d) resolve(k)
              }
              return (
                <motion.tr
                  key={k}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className={!d || done ? 'ok' : critical ? 'bad' : 'warn'}
                >
                  <th>
                    {!d ? '✓' : done ? '✓' : critical ? '✕' : '▲'} {f}
                  </th>
                  {[GEMINI[i][f], ADAPTION[i][f], RULES[i][f]].map((v, n) => (
                    <td key={n}>
                      {d ? (
                        <button className="btn-sm" onClick={() => pick(v)}>
                          {v}
                        </button>
                      ) : (
                        v
                      )}
                    </td>
                  ))}
                  <td>
                    <div className="inline-actions">
                      <input
                        aria-label={f}
                        value={meds[i][f]}
                        onChange={e => edit(f, e.target.value)}
                      />
                      {d && !done && (
                        <button className="btn-sm btn-primary" onClick={() => resolve(k)}>
                          Confirm
                        </button>
                      )}
                    </div>
                  </td>
                </motion.tr>
              )
            })}
          </tbody>
        </table>

        {new Set(meds.map(x => x.name.toLowerCase())).size < meds.length && (
          <p className="bad">▲ Duplicate medicine name (simulated check)</p>
        )}
        {FIELDS.filter(f => !meds[i][f].trim()).map(f => (
          <p className="bad" key={f}>
            ▲ Missing {f} (simulated check)
          </p>
        ))}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            marginTop: 16,
            paddingTop: 14,
            borderTop: '1px solid var(--hairline)',
          }}
        >
          <div>
            <button
              className="btn-ghost"
              onClick={() => {
                setRetry('Reading…')
                setTimeout(
                  () =>
                    setRetry(
                      `First read: ${GEMINI[i].frequency}. Stronger retry: ${GEMINI[i].frequency}. Pharmacist review is still required.`,
                    ),
                  1100,
                )
              }}
            >
              Retry with stronger Gemini
            </button>
            {retry && (
              <p aria-live="polite" className="muted" style={{ margin: '8px 0 0', fontSize: 12.5 }}>
                {retry}
              </p>
            )}
          </div>
          <Link className="btn btn-primary" to="/approve">
            Go to read-back &amp; approval
          </Link>
        </div>
      </section>
    </div>
  )
}

function ApproveMock({ meds, resolved, approved, approve, revision }: Store) {
  const [read, setRead] = useState(false)
  const n = countUnresolved(resolved)
  const hasMissing = meds.some(m => FIELDS.some(f => !m[f].trim()))

  return (
    <>
      <div style={{ display: 'grid', gap: 14, marginBottom: 18 }}>
        {meds.map((m, idx) => {
          const totalTabs =
            (+m.dose || 0) *
            m.frequency.split('-').reduce((a, b) => a + (+b || 0), 0) *
            (+m.duration || 0)
          return (
            <div className="card" style={{ marginBottom: 0 }} key={`${m.name}-${idx}`}>
              <div className="card-head" style={{ marginBottom: 8 }}>
                <div>
                  <p className="eyebrow">Medicine {idx + 1} of {meds.length}</p>
                  <h2>
                    {m.name} {m.strength}
                  </h2>
                </div>
                <button className="btn-sm" onClick={() => speak(sentence(m, 'en'), 'en')}>
                  ▶ Read back
                </button>
              </div>
              <p style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 500 }}>
                {sentence(m, 'en')}
              </p>
              <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
                Total quantity: <strong>{totalTabs} tablets</strong> · Schedule {m.frequency} · {m.food} food · {m.duration} days
              </p>
            </div>
          )
        })}
      </div>

      <section className="card">
        <p className="eyebrow">Safety gate &amp; single-QR plan binding</p>
        <h2>Pharmacist sign-off for RX-1042</h2>

        {n > 0 && (
          <p className="bad" style={{ marginTop: 8 }}>
            ✕ {n} {n === 1 ? 'discrepancy is' : 'discrepancies are'} still unresolved.{' '}
            <Link to="/verify">Resolve them in Verification</Link>
          </p>
        )}

        <p className="muted" style={{ fontSize: 13 }}>
          Approving RX-1042 creates one unified patient plan covering all {meds.length} medicines and unlocks its single prescription-level QR code (<strong>DD-QR-RX1042</strong>).
        </p>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            flexWrap: 'wrap',
            marginTop: 14,
            paddingTop: 14,
            borderTop: '1px solid var(--hairline)',
          }}
        >
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={read || approved}
              onChange={e => setRead(e.target.checked)}
            />
            <span>I have read back and confirmed every medicine</span>
          </label>

          <button
            className="btn-primary"
            disabled={n > 0 || !read || approved || hasMissing}
            onClick={approve}
          >
            {approved ? '✓ Prescription approved' : 'Approve patient plan'}
          </button>
        </div>

        <AnimatePresence>
          {approved && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              style={{ marginTop: 18, textAlign: 'center' }}
            >
              <motion.div
                className="stamp"
                initial={{ scale: 1.8, opacity: 0, rotate: -18 }}
                animate={{ scale: 1, opacity: 1, rotate: -4 }}
              >
                ✓ Approved · Plan v{revision}
              </motion.div>
              <p className="muted" style={{ fontSize: 13, margin: '10px 0 14px' }}>
                Prescription QR <strong>DD-QR-RX1042</strong> is now active for Sticker Studio and Voice guidance.
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Link className="btn btn-primary" to="/stickers">
                  Open Sticker Studio
                </Link>
                <Link className="btn btn-ghost" to="/voice">
                  Preview voice instructions
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </>
  )
}

/** ElevenLabs preview of one medicine, exactly as the patient will hear it (backend script + audio). */
/** The name is read aloud to the patient as written, so a name that looks like it holds part of the
 *  directions is pointed out here. The pharmacist decides; nothing is changed automatically. */
function NameWarning({ w, unit, fix }: { w?: string[]; unit?: string[]; fix?: boolean }) {
  if (!w?.length && !unit?.length) return null
  return (
    <>
      {!!w?.length && (
        <p className="bad" style={{ margin: '4px 0 0', fontSize: 13 }}>
          ⚠ Check this name: it {w.join('; it ')}. The patient voice reads it exactly as written.
          {fix && <> <Link to="/verify">Correct it in Verification</Link></>}
        </p>
      )}
      {!!unit?.length && (
        <p className="bad" style={{ margin: '4px 0 0', fontSize: 13 }}>
          ⚠ Check the dose unit: {unit.join('; ')}.{fix && <> <Link to="/verify">Correct it in Verification</Link></>}
        </p>
      )}
    </>
  )
}

function VoicePreviewButton({ rid, line, lang, fallbackText, onProblem }: { rid: string; line: number; lang: string; fallbackText: string; onProblem?: (p: VoiceProblem | null) => void }) {
  const [state, setState] = useState<'idle' | 'loading' | 'audio' | 'browser'>('idle')
  const [why, setWhy] = useState<VoiceProblem | null>(null)
  return (
    <button
      className="btn-sm btn-mint"
      disabled={state === 'loading'}
      onClick={async () => {
        setState('loading')
        const r = await playVoice(api.voiceUrl(rid, line, lang), () => setState('idle'))
        const p = r === 'fallback' ? lastVoiceProblem() : null
        setWhy(p)
        onProblem?.(p)
        if (r === 'fallback') {
          speak(fallbackText, (lang in L ? lang : 'en') as Lang)
          setState('browser')
        } else setState('audio')
      }}
      title={state === 'browser' ? `Browser voice used. ${why?.error ?? ''} ${why?.hint ?? ''}`.trim() : 'ElevenLabs voice the patient will hear'}
    >
      {state === 'loading' ? 'Generating…' : state === 'browser' ? `▶ Browser voice (${voiceProblemLabel(why)})` : '▶ Patient voice'}
    </button>
  )
}

function VoiceLive({ review, lang }: Store & { review: ReviewState; lang: Lang }) {
  const approvedLang = review.approved_plan?.language
  const [l, setL] = useState<string>(approvedLang ?? review.languages[0] ?? lang)
  const [scripts, setScripts] = useState<VoiceScript[]>([])
  const [status, setStatus] = useState<VoiceStatus | null>(null)
  const [err, setErr] = useState('')
  const [problem, setProblem] = useState<VoiceProblem | null>(null)
  const meds = medsFromReview(review)
  useEffect(() => {
    api.voiceStatus().then(setStatus).catch(() => setStatus(null))
  }, [])
  useEffect(() => {
    setErr('')
    api.voiceScripts(review.review_id, l).then(r => setScripts(r.medicines)).catch(e => setErr((e as Error).message))
    return () => stopVoice()
  }, [review.review_id, review.decisions.length, review.approved, l])

  return (
    <>
      <section className="card">
        <div className="card-head">
          <div>
            <p className="eyebrow">ElevenLabs · reviewed voice templates</p>
            <h2>What the patient will hear</h2>
            <p>
              {status?.live
                ? `ElevenLabs key is set on the server (${status.model}). Each sentence is built only from your approved values.`
                : status?.stub
                  ? 'Test mode: a short tone stands in for ElevenLabs audio (DAWAI_TTS_STUB=1).'
                  : 'ElevenLabs key not set on the server: preview uses your browser voice. Add ELEVENLABS_API_KEY to .env.'}
            </p>
            {status && <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>Template status ({l}): {status.template_status[l]}</p>}
            {problem && (
              <p className="bad" style={{ fontSize: 13 }}>
                ✕ ElevenLabs did not make this clip ({voiceProblemLabel(problem)}), so your browser voice played. {problem.hint || problem.error}
              </p>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(review.languages.includes('en') ? review.languages : ['en', ...review.languages]).map(k => (
            <button key={k} aria-pressed={k === l} onClick={() => { stopVoice(); setL(k) }}>
              {(L as any)[k]?.label ?? k}{k === approvedLang ? ' · patient' : ''}
            </button>
          ))}
        </div>
        {err && <p className="bad">✕ {err}</p>}
      </section>
      <div style={{ display: 'grid', gap: 14 }}>
        {scripts.map(sc => {
          const m = meds.find(x => x.lineIndex === sc.line_index)
          return (
            <div className="card" style={{ marginBottom: 0 }} key={sc.line_index}>
              <p className="eyebrow">{m?.name ?? `Medicine ${sc.line_index}`}</p>
              {sc.ready ? (
                <>
                  <p style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 600, color: 'var(--teal)' }}>{sc.text}</p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <VoicePreviewButton rid={review.review_id} line={sc.line_index} lang={l} fallbackText={sc.text ?? ''} onProblem={setProblem} />
                    <button className="btn-sm" onClick={() => pauseVoice()}>❚❚ Pause</button>
                    <button className="btn-sm" onClick={() => resumeVoice()}>Resume</button>
                  </div>
                </>
              ) : (
                <p className="muted" style={{ margin: 0 }}>Review every field of this medicine in Verification to hear its voice.</p>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}

export function Voice(props: Store & { lang: Lang }) {
  return props.review ? <VoiceLive {...props} review={props.review} /> : <VoiceMock {...props} />
}

function VoiceMock({ meds, lang }: Store & { lang: Lang }) {
  const [l, setL] = useState<Lang>(lang)
  const [rate, setRate] = useState(1)
  const [on, setOn] = useState('')

  return (
    <>
      <section className="card">
        <div className="card-head">
          <div>
            <p className="eyebrow">Reviewed voice templates</p>
            <h2>Multilingual audio verification</h2>
            <p>ElevenLabs is not connected yet. This preview uses your browser’s speech synthesis.</p>
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span className="muted" style={{ fontSize: 12.5 }}>Voice pace</span>
            <select value={rate} onChange={e => setRate(+e.target.value)}>
              <option value="1">Normal (1.0×)</option>
              <option value="0.7">Slow (0.7×)</option>
            </select>
          </label>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(Object.keys(L) as Lang[]).map(k => (
            <button
              key={k}
              aria-pressed={k === l}
              onClick={() => {
                setL(k)
                speechSynthesis?.cancel()
              }}
            >
              {L[k].label}
            </button>
          ))}
        </div>
      </section>

      <div style={{ display: 'grid', gap: 14 }}>
        {meds.map((m, idx) => (
          <div className="card" style={{ marginBottom: 0 }} key={`${m.name}-${idx}`}>
            <div className="card-head" style={{ marginBottom: 8 }}>
              <div>
                <p className="eyebrow">{m.name} {m.strength}</p>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--teal)' }}>
                  {sentence(m, l)}
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn-primary btn-sm"
                onClick={() => {
                  speak(sentence(m, l), l, rate)
                  setOn(m.name)
                }}
              >
                ▶ Play or replay
              </button>
              <button className="btn-sm" onClick={() => speechSynthesis?.pause()}>
                ❚❚ Pause
              </button>
              <button className="btn-sm" onClick={() => speechSynthesis?.resume()}>
                Resume
              </button>
              {on === m.name && (
                <span className="eq" aria-label="Playing">
                  <i />
                  <i />
                  <i />
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

/* =========================================================================
   LIVE SCREENS: connected to the Dawai Dost backend (run_api.py)
   ========================================================================= */

void IntakeMock // the simulated intake is kept for reference; the live one below replaces it

const LIVE_STAGES = [
  'Uploading photo',
  'Gemini Vision · reading the photo (3 independent runs)',
  'Transcribing the medicine lines',
  'Adaption model · reading the text',
  'Rules parser · reading the text',
  'Agreement gate · comparing every field',
]

export function Intake({ setReview }: Store) {
  const [file, setFile] = useState<Blob | null>(null)
  const [img, setImg] = useState('')
  const [warn, setWarn] = useState('')
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState(0)
  const [error, setError] = useState('')
  const [noAdaption, setNoAdaption] = useState(false)
  const go = useNavigate()

  useEffect(() => {
    if (!busy) return
    const t = setInterval(() => setStage(v => Math.min(v + 1, LIVE_STAGES.length - 1)), 5000)
    return () => clearInterval(t)
  }, [busy])

  const load = (f?: Blob | null) => {
    if (!f || !f.type.startsWith('image/')) return
    setFile(f)
    setError('')
    const url = URL.createObjectURL(f)
    setImg(url)
    const i = new Image()
    i.onload = () => {
      const c = document.createElement('canvas')
      c.width = c.height = 50
      const x = c.getContext('2d')!
      x.drawImage(i, 0, 0, 50, 50)
      const d = x.getImageData(0, 0, 50, 50).data
      let sum = 0
      for (let p = 0; p < d.length; p += 4) sum += (d[p] + d[p + 1] + d[p + 2]) / 3
      setWarn(sum / 2500 < 70 ? '▲ Image looks dark. Retake in brighter light if possible.' : '✓ Brightness check passed.')
    }
    i.src = url
  }

  const sample = async (n: 1 | 2 | 3) => {
    setError('')
    try {
      load(await api.demoImage(n))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const process = async () => {
    if (!file) return
    setBusy(true)
    setStage(0)
    setError('')
    try {
      const r = await api.upload(file, 'prescription.png', noAdaption)
      setReview(r)
      go('/verify')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <label className="drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); load(e.dataTransfer.files[0]) }}>
        <p className="eyebrow">Step 1 · Prescription capture</p>
        <h2 style={{ marginBottom: 8 }}>Drop a prescription image, browse, or use the camera</h2>
        <p className="muted" style={{ margin: '0 0 14px' }}>
          Every prescription is read by three independent readers. Nothing reaches the patient before you approve it.
        </p>
        <input type="file" accept="image/*" capture="environment" onChange={e => load(e.target.files?.[0])} />
      </label>

      <div className="card">
        <p className="eyebrow">No prescription to hand?</p>
        <div className="inline-actions">
          {([1, 2, 3] as const).map(n => (
            <button key={n} className="btn-ghost" disabled={busy} onClick={() => sample(n)}>
              Sample prescription {n}
            </button>
          ))}
        </div>
        <small className="muted">Synthetic SAMPLE prescriptions (fake clinic and patient), safe for demos.</small>
      </div>

      {img && (
        <div className="card">
          <div className="card-head">
            <div>
              <p className="eyebrow">Captured image</p>
              <h2>Quality preview</h2>
            </div>
            <div className="inline-actions">
              <button className="btn-primary" disabled={busy} onClick={process}>
                {busy ? 'Reading…' : 'Read prescription'}
              </button>
              <button className="btn-ghost" disabled={busy} onClick={() => { setImg(''); setFile(null) }}>
                Remove
              </button>
            </div>
          </div>
          <img src={img} alt="Uploaded prescription" />
          <p style={{ marginTop: 12, fontWeight: 600 }}>{warn}</p>
          <label className="muted" style={{ fontSize: 12.5, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={noAdaption} onChange={e => setNoAdaption(e.target.checked)} />
            Development only: run without the Adaption model (two-reader check, clearly marked)
          </label>
        </div>
      )}

      {busy && (
        <div className="card">
          <div className="card-head">
            <div>
              <p className="eyebrow">Three-reader pipeline</p>
              <h2>Reading &amp; cross-checking every field</h2>
              <p>This usually takes 20–60 seconds.</p>
            </div>
          </div>
          <progress max={LIVE_STAGES.length} value={stage + 0.5} />
          <div style={{ marginTop: 14, display: 'grid', gap: 6 }}>
            {LIVE_STAGES.slice(0, stage + 1).map((t, i) => (
              <motion.p initial={{ x: -10, opacity: 0 }} animate={{ x: 0, opacity: 1 }} key={t} style={{ margin: 0, fontWeight: i === stage ? 700 : 500 }}>
                {i < stage ? '✓' : '◌'} {t}
              </motion.p>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="card">
          <p className="bad" style={{ margin: 0 }}>✕ {error}</p>
        </div>
      )}
    </>
  )
}

/** Reader names as people read them: "gemini_run1, gemini_run2, rules_parser" -> "Gemini, Rules parser". */
function pretty(t: string): string {
  return t
    .replace(/gemini_run\d(, gemini_run\d)*/g, 'Gemini')
    .replace(/rules_parser/g, 'Rules parser')
    .replace(/\badaption\b/g, 'Adaption')
}

function lineText(l: LineCheck): string {
  return l.source_lines.rules_parser || l.source_lines.gemini_run1 || l.source_lines.gemini_run2 || l.source_lines.adaption || `Medicine ${l.line_index}`
}

function FieldEditor({ field, initial, onSave, busy }: { field: FieldId; initial: unknown; onSave: (raw: string) => void; busy: boolean }) {
  const start = initial === null || initial === undefined ? '' : String(initial)
  const [v, setV] = useState(start)
  useEffect(() => setV(start), [start])
  const choices = CHOICES[field]
  return (
    <div className="inline-actions">
      {choices ? (
        <select aria-label={FIELD_LABEL[field]} value={v} onChange={e => setV(e.target.value)}>
          <option value="">choose…</option>
          {choices.map(c => <option key={c} value={c}>{show(c === 'true' ? true : c === 'false' ? false : c)}</option>)}
        </select>
      ) : (
        <input aria-label={FIELD_LABEL[field]} value={v} onChange={e => setV(e.target.value)} style={{ width: field === 'medicine_name' ? 170 : 70 }} />
      )}
      <button className="btn-sm btn-primary" disabled={busy} onClick={() => onSave(v)}>
        Confirm
      </button>
    </div>
  )
}

function VerifyLive({ review, setReview }: Store & { review: ReviewState }) {
  const lines = review.gate.lines
  const removed = new Set(Object.keys(review.removed_lines).map(Number))
  const [sel, setSel] = useState(lines[0]?.line_index ?? 1)
  const [focus, setFocus] = useState<FieldId | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [removeWhy, setRemoveWhy] = useState('')
  const [editing, setEditing] = useState<string[]>([])
  const line = lines.find(l => l.line_index === sel) ?? lines[0]
  const id = review.review_id
  const present = presentReaders(line)
  const open = review.pending_fields.length + review.pending_acknowledgements.length

  const run = async (p: Promise<ReviewState>) => {
    setBusy(true)
    setErr('')
    try {
      setReview(await p)
      setEditing([])
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const unanimous = FIELD_IDS.flatMap(f => {
    const fc = line.fields.find(x => x.field === f)!
    if (!isPending(review, line.line_index, f) || fc.status !== 'incomplete') return []
    const vs = readerVotes(fc).filter(v => present.has(v.reader))
    if (vs.length < 2 || vs.some(v => v.varies)) return []
    if (!vs.every(v => JSON.stringify(v.value) === JSON.stringify(vs[0].value))) return []
    return [{ f, useReader: vs[0].useReader! }]
  })
  const acceptUnanimous = () =>
    run(
      unanimous.reduce<Promise<ReviewState>>(
        (p, u) => p.then(() => api.decide(id, line.line_index, u.f, { use_reader: u.useReader, note: 'all available readers agreed' })),
        Promise.resolve(review),
      ),
    )
  const lineProblems = review.problems.filter(
    p =>
      p.startsWith(`line ${line.line_index}:`) &&
      !p.includes('not reviewed') &&
      !p.includes('notes not acknowledged') &&
      !FIELD_IDS.some(f => p.endsWith(`${f} has no value`) && isPending(review, line.line_index, f)) &&
      !((p.includes('every time slot') || p.includes('no dose at any time')) &&
        FIELD_IDS.some(f => f.startsWith('dosage') && isPending(review, line.line_index, f))),
  )

  const openOn = (l: LineCheck) =>
    review.pending_fields.filter(p => p.line_index === l.line_index).length +
    (review.pending_acknowledgements.includes(l.line_index) ? 1 : 0)
  const box = line.fields.find(f => f.field === focus)?.evidence ?? line.fields.find(f => f.evidence)?.evidence ?? null

  return (
    <div className="split split-verify">
      <section className="card">
        <div className="card-head">
          <div>
            <p className="eyebrow">Source prescription · RX-{id}</p>
            <h2>Photo &amp; medicine lines</h2>
          </div>
        </div>
        <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', border: '1px solid var(--hairline)' }}>
          <img src={api.imageUrl(id)} alt="Prescription photo" style={{ width: '100%', display: 'block' }} />
          {box && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: `${box.xmin / 10 - 1}%`,
                top: `${box.ymin / 10 - 1}%`,
                width: `${(box.xmax - box.xmin) / 10 + 2}%`,
                height: `${(box.ymax - box.ymin) / 10 + 2}%`,
                border: '3px solid #FF967B',
                borderRadius: 6,
                boxShadow: '0 0 0 9999px rgba(16,39,42,0.25)',
                transition: 'all .2s',
              }}
            />
          )}
        </div>
        <div className="paper" style={{ marginTop: 12 }}>
          {lines.map(l => (
            <p key={l.line_index} className={l.line_index === sel ? 'hl' : ''} onClick={() => { setSel(l.line_index); setFocus(null) }}
              style={removed.has(l.line_index) ? { textDecoration: 'line-through', opacity: 0.5 } : undefined}>
              ℞ {lineText(l)}{' '}
              {!removed.has(l.line_index) && openOn(l) > 0 && (
                <span className="status-badge review" style={{ marginLeft: 8, fontFamily: 'var(--sans)' }}>{openOn(l)} to review</span>
              )}
              {!removed.has(l.line_index) && openOn(l) === 0 && (
                <span className="status-badge approved" style={{ marginLeft: 8, fontFamily: 'var(--sans)' }}>✓</span>
              )}
            </p>
          ))}
        </div>
        <small className="muted">
          The orange box shows where Gemini read the selected field.
          {review.gate.reduced_gate && ' Development mode: Adaption was not used for this prescription.'}
          {review.gate.precomputed_readers.length > 0 && ' Adaption answers for this prescription were precomputed.'}
        </small>
      </section>

      <section className="card scroll">
        <div className="card-head">
          <div>
            <p className="eyebrow">Medicine {line.line_index} of {lines.length} · three-reader comparison</p>
            <h2>{show(currentValue(review, line, 'medicine_name'))}</h2>
            <NameWarning w={review.name_warnings?.[String(line.line_index)]?.current} unit={review.name_warnings?.[String(line.line_index)]?.unit} />
            <p>{open === 0 ? 'Everything is reviewed. Continue to read-back.' : `${open} ${open === 1 ? 'item' : 'items'} left to review on this prescription.`}</p>
          </div>
          <span className={`status-badge ${line.status === 'green' ? 'approved' : 'review'}`}>
            {line.status === 'green' ? '✓ All readers agree' : line.status === 'incomplete' ? '◌ A reader was unavailable' : '⚑ Needs review'}
          </span>
        </div>

        {removed.has(line.line_index) ? (
          <p className="muted">Removed from the plan: {review.removed_lines[String(line.line_index)]}</p>
        ) : (
          <>
            {line.line_reasons.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                {line.line_reasons.map(r => <p key={r} className="muted" style={{ margin: '2px 0', fontSize: 12.5 }}>• {pretty(r)}</p>)}
                {review.pending_acknowledgements.includes(line.line_index) && (
                  <button className="btn-sm btn-primary" disabled={busy} onClick={() => run(api.acknowledge(id, line.line_index))}>
                    I have read these notes
                  </button>
                )}
              </div>
            )}

            {unanimous.length > 0 && (
              <div className="inline-actions" style={{ margin: '4px 0 12px' }}>
                <button className="btn-sm btn-mint" disabled={busy} onClick={acceptUnanimous}>
                  Accept {unanimous.length} {unanimous.length === 1 ? 'field' : 'fields'} where every available reader agrees
                </button>
                <small className="muted">Only fields with no disagreement. Each one is still recorded as your decision.</small>
              </div>
            )}
            <div style={{ overflowX: 'auto' }}>
            <table style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th>Field</th>
                  {['gemini', 'adaption', 'rules_parser'].map(r => <th key={r}>{READER_LABEL[r]}</th>)}
                  <th>Pharmacist value</th>
                </tr>
              </thead>
              <tbody>
                {FIELD_IDS.map(f => {
                  const fc = line.fields.find(x => x.field === f)!
                  const pending = isPending(review, line.line_index, f) || editing.includes(f)
                  const decided = decisionFor(review, line.line_index, f)
                  const votes = readerVotes(fc)
                  const counts = new Map<string, { n: number; useReader?: string; value: unknown }>()
                  for (const v of votes) {
                    if (v.varies || !present.has(v.reader) || v.value === null || v.value === undefined) continue
                    const k = JSON.stringify(v.value)
                    const c = counts.get(k) ?? { n: 0, useReader: v.useReader, value: v.value }
                    c.n++
                    counts.set(k, c)
                  }
                  const majority = [...counts.values()].find(c => c.n >= 2)
                  const nameWarn = f === 'medicine_name' ? review.name_warnings?.[String(line.line_index)] : undefined
                  return (
                    <tr key={f} className={!pending ? 'ok' : fc.status === 'flag' && f.startsWith('dosage') ? 'bad' : 'warn'} onClick={() => setFocus(f)}>
                      <th style={{ whiteSpace: 'normal', maxWidth: 190 }}>
                        {!pending ? '✓' : fc.status === 'incomplete' ? '◌' : '▲'} {FIELD_LABEL[f]}
                        {pending && fc.status === 'flag' && fc.reasons.length > 0 && (
                          <small className="muted" style={{ display: 'block', fontWeight: 400 }}>{pretty(fc.reasons[0])}</small>
                        )}
                      </th>
                      {['gemini', 'adaption', 'rules_parser'].map(r => {
                        const v = votes.find(x => x.reader === r)
                        if (!v || !present.has(r)) return <td key={r} className="muted">offline</td>
                        if (v.varies) return <td key={r} title="Gemini's three runs disagree">varies: {v.varies.map(show).join(' / ')}</td>
                        return (
                          <td key={r}>
                            {pending && v.useReader ? (
                              <button className="btn-sm" disabled={busy} onClick={() => run(api.decide(id, line.line_index, f, { use_reader: v.useReader }))}
                                title={f === 'medicine_name' ? (nameWarn?.readers[v.useReader] ?? []).join('; ') : undefined}>
                                {f === 'medicine_name' && (nameWarn?.readers[v.useReader] ?? []).length > 0 && '⚠ '}
                                {show(v.value)}
                              </button>
                            ) : (
                              show(v.value)
                            )}
                          </td>
                        )
                      })}
                      <td>
                        {pending ? (
                          <>
                            {majority && (
                              <button className="btn-sm btn-mint" disabled={busy} style={{ marginBottom: 6 }}
                                onClick={() => run(api.decide(id, line.line_index, f, { use_reader: majority.useReader }))}>
                                Use {show(majority.value)} ({majority.n} readers agree)
                              </button>
                            )}
                            <FieldEditor field={f} initial={decided ? decided.value : fc.status === 'agree' ? fc.value : majority?.value ?? null} busy={busy}
                              onSave={raw => run(api.decide(id, line.line_index, f, { value: parseValue(f, raw) }))} />
                          </>
                        ) : (
                          <span>
                            {show(currentValue(review, line, f))}
                            {decided && <small className="muted"> · decided</small>}{' '}
                            <button className="btn-sm btn-ghost" disabled={busy} onClick={() => setEditing(v => [...v, f])}>
                              Change
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>

            {lineProblems.length > 0 && (
              <div style={{ marginTop: 10 }}>
                {lineProblems.map(p => <p key={p} className="bad" style={{ margin: '2px 0', fontSize: 13 }}>✕ {p.replace(/^line \d+: /, '')}</p>)}
              </div>
            )}

            <div className="inline-actions" style={{ marginTop: 12 }}>
              <input placeholder="Reason, e.g. struck through" value={removeWhy} onChange={e => setRemoveWhy(e.target.value)} />
              <button className="btn-sm btn-ghost" disabled={busy || !removeWhy.trim()}
                onClick={() => run(api.remove(id, line.line_index, removeWhy)).then(() => setRemoveWhy(''))}>
                Remove this medicine
              </button>
            </div>
          </>
        )}

        {err && <p className="bad">✕ {err}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--hairline)' }}>
          <Link className="btn btn-primary" to="/approve">Go to read-back &amp; approval</Link>
        </div>
      </section>
    </div>
  )
}

export function Verify(props: Store) {
  return props.review ? <VerifyLive {...props} review={props.review} /> : <VerifyMock {...props} />
}

function ApproveLive({ review, setReview, meds, planUrl }: Store & { review: ReviewState }) {
  const [read, setRead] = useState(false)
  const [lang, setLang] = useState<string>(review.languages[0] ?? 'hi')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const approved = review.approved

  const doApprove = async () => {
    setBusy(true)
    setErr('')
    try {
      const r = await api.approve(review.review_id, 'pharmacist', lang)
      setReview(r.review)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div style={{ display: 'grid', gap: 14, marginBottom: 18 }}>
        {meds.map((m, idx) => (
          <div className="card" style={{ marginBottom: 0 }} key={`${m.name}-${idx}`}>
            <div className="card-head" style={{ marginBottom: 8 }}>
              <div>
                <p className="eyebrow">Medicine {idx + 1} of {meds.length}</p>
                <h2>{m.name}</h2>
                {!approved && <NameWarning w={m.lineIndex !== undefined ? review.name_warnings?.[String(m.lineIndex)]?.current : undefined}
                  unit={m.lineIndex !== undefined ? review.name_warnings?.[String(m.lineIndex)]?.unit : undefined} fix />}
                {/* The exact icons the patient and caregiver apps will show for this medicine. */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }} aria-label="Patient icons">
                  <MedicineToken color={m.color} shape={m.shape} svg={m.tokenSvg} size={30} />
                  {m.asNeeded ? (
                    <WhenNeededSymbol size={24} />
                  ) : (
                    slotsOf(m).map((q, i) => (q > 0 ? <TimeOfDaySymbol key={i} slot={i as 0 | 1 | 2 | 3} active size={24} /> : null))
                  )}
                  <FoodRelationSymbol food={m.food} size={24} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className="btn-sm" onClick={() => speak(sentence(m, 'en'), 'en')}>▶ Read back</button>
                {m.lineIndex !== undefined && (
                  <VoicePreviewButton rid={review.review_id} line={m.lineIndex} lang={lang} fallbackText={sentence(m, (lang in L ? lang : 'en') as Lang)} />
                )}
              </div>
            </div>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 500 }}>{sentence(m, 'en')}</p>
          </div>
        ))}
      </div>

      <section className="card">
        <p className="eyebrow">Safety gate · one prescription, one plan, one QR</p>
        <h2>Pharmacist sign-off for RX-{review.review_id}</h2>

        {!approved && review.problems.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <p className="bad" style={{ margin: '0 0 4px' }}>
              ✕ {review.problems.length} {review.problems.length === 1 ? 'item is' : 'items are'} still open. <Link to="/verify">Resolve them in Verification</Link>
            </p>
            {review.problems.slice(0, 6).map(p => <p key={p} className="muted" style={{ margin: 0, fontSize: 12.5 }}>• {p}</p>)}
          </div>
        )}

        {!approved && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--hairline)' }}>
            <div style={{ display: 'grid', gap: 8 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span>Patient's language</span>
                <select value={lang} onChange={e => setLang(e.target.value)}>
                  {review.languages.map(k => <option key={k} value={k}>{(L as any)[k]?.label ?? k}</option>)}
                </select>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={read} onChange={e => setRead(e.target.checked)} />
                <span>I have read back and confirmed every medicine</span>
              </label>
            </div>
            <button className="btn-primary" disabled={!review.can_approve || !read || busy} onClick={doApprove}>
              {busy ? 'Approving…' : 'Approve patient plan'}
            </button>
          </div>
        )}
        {err && <p className="bad">✕ {err}</p>}

        <AnimatePresence>
          {approved && planUrl && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} style={{ marginTop: 18, textAlign: 'center' }}>
              <motion.div className="stamp" initial={{ scale: 1.8, opacity: 0, rotate: -18 }} animate={{ scale: 1, opacity: 1, rotate: -4 }}>
                ✓ Approved · Plan {review.plan_id}
              </motion.div>
              <div style={{ width: 200, margin: '16px auto 8px' }}>
                <RealQR text={planUrl} />
              </div>
              <p className="muted" style={{ fontSize: 13, margin: '0 0 14px' }}>
                Scan to open the patient plan: <a href={planUrl} target="_blank" rel="noreferrer">{planUrl}</a>
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Link className="btn btn-primary" to="/stickers">Open Sticker Studio</Link>
                <Link className="btn btn-ghost" to="/voice">Preview voice instructions</Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </>
  )
}

export function Approve(props: Store) {
  return props.review ? <ApproveLive {...props} review={props.review} /> : <ApproveMock {...props} />
}
