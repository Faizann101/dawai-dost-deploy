import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  L,
  Lang,
  GEMINI,
  ADAPTION,
  RULES,
  FIELDS,
  PrescriptionRecord,
  countUnresolved,
  getPrescriptionRecords,
  buildPatientPlan,
} from './data'
import {
  MedicineToken,
  TimeOfDaySymbol,
  FoodRelationSymbol,
  QuantityDots,
  PrescriptionQR,
} from './symbols'
import type { Store, Prefs } from './main'

function Drawer({
  open,
  close,
  children,
}: {
  open: boolean
  close: () => void
  children: React.ReactNode
}) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="v"
            className="veil"
            onClick={close}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            key="d"
            role="dialog"
            aria-modal="true"
            className="drawer"
            initial={{ x: 440 }}
            animate={{ x: 0 }}
            exit={{ x: 440 }}
            transition={{ type: 'tween', duration: 0.22 }}
          >
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
              <button className="btn-sm btn-ghost" onClick={close}>
                Close ✕
              </button>
            </div>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

/* =========================================================
   STICKER STUDIO — Strictly 1 QR per prescription
   ========================================================= */
export function Stickers({
  meds,
  approved,
  revision,
  rxId,
  planUrl,
  review,
  lang = 'en',
}: Store & { lang?: Lang }) {
  const [off, setOff] = useState<number[]>([])
  const [copies, setCopies] = useState(1)
  const [selectedTarget, setSelectedTarget] = useState<'qr' | number>('qr')

  const built = buildPatientPlan(rxId, review ? 'Patient' : 'PT-402', lang, meds, approved, revision)
  const plan = planUrl ? { ...built, planUrl, qrCodeId: `QR-${review?.plan_id}` } : built
  const included = plan.medicines.filter(m => !off.includes(m.index))
  const selectedMed =
    typeof selectedTarget === 'number'
      ? plan.medicines.find(m => m.index === selectedTarget) ?? null
      : null

  const toggleInclude = (idx: number) => {
    setOff(prev =>
      prev.includes(idx) ? prev.filter(x => x !== idx) : [...prev, idx],
    )
  }

  return (
    <>
      <section className="dark studio-rx-banner">
        <div>
          <p className="eyebrow">One prescription · One patient plan · Strictly 1 QR code</p>
          <h2>
            {plan.prescriptionId} → {plan.planId} (v{plan.revision})
          </h2>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
            Patient <strong>{plan.patientRef}</strong> · Only <strong>1 QR sticker</strong> is generated for the entire prescription. Individual medicine strip stickers carry visual dosage symbols without duplicating QR codes.
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <span className="studio-qr-pill">
            <span>1 Prescription QR:</span>
            <span>{plan.qrCodeId}</span>
          </span>
          <span style={{ fontSize: 11.5, color: 'rgba(240,231,218,0.68)' }}>
            {planUrl ? 'Scannable QR' : 'Simulated QR preview'} · {plan.planUrl.replace(/^https?:\/\//, '')}
          </span>
        </div>
      </section>

      <div className="studio-layout">
        {/* Left column: 1 Prescription QR + Medicine strip visual labels */}
        <div>
          <section className="card">
            <div className="card-head" style={{ marginBottom: 10 }}>
              <div>
                <p className="eyebrow">Primary prescription label (1 only)</p>
                <h2>Prescription QR sticker</h2>
                <p>One unique QR code linking all {plan.medicines.length} medicines in {plan.planId}.</p>
              </div>
            </div>

            <div
              className={`studio-med-item ${selectedTarget === 'qr' ? 'selected' : ''}`}
              style={{ marginBottom: 18 }}
              onClick={() => setSelectedTarget('qr')}
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setSelectedTarget('qr')
                }
              }}
            >
              <div className="studio-med-left">
                <PrescriptionQR prescriptionId={plan.prescriptionId} className="brand-mark" url={planUrl ?? undefined} />
                <div className="studio-med-meta">
                  <strong>{plan.qrCodeId} (1 QR only)</strong>
                  <span>Complete plan · {plan.medicines.length} medicines</span>
                </div>
              </div>
              <span className={`status-badge ${selectedTarget === 'qr' ? 'approved' : 'neutral'}`}>
                {selectedTarget === 'qr' ? 'Inspecting' : 'Inspect'}
              </span>
            </div>

            <div className="card-head" style={{ marginBottom: 10 }}>
              <div>
                <p className="eyebrow">Medicine strip visual labels (no QR)</p>
                <h2>Medicine labels ({included.length}/{plan.medicines.length})</h2>
                <p>Visual-only stickers showing colour, shape, timing, dose, and food symbols.</p>
              </div>
            </div>

            <div className="studio-med-list">
              {plan.medicines.map(m => {
                const active = !off.includes(m.index)
                const isSelected = selectedTarget === m.index
                return (
                  <div
                    key={`${m.name}-${m.index}`}
                    className={`studio-med-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelectedTarget(m.index)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedTarget(m.index)
                      }
                    }}
                  >
                    <div className="studio-med-left">
                      <input
                        type="checkbox"
                        checked={active}
                        aria-label={`Include ${m.name} visual label`}
                        onClick={e => e.stopPropagation()}
                        onChange={() => toggleInclude(m.index)}
                      />
                      <MedicineToken color={m.color} shape={m.shape} size={26} />
                      <div className="studio-med-meta">
                        <strong>
                          {m.name} {m.strength}
                        </strong>
                        <span>
                          {m.frequency} · {m.food === 'any' ? 'any time' : `${m.food} food`}{m.duration ? ` · ${m.duration}d` : ''}{m.totalTablets ? ` (${m.totalTablets} ${m.unit === 'ml' ? 'ml' : m.unit === 'capsule' ? 'caps' : m.unit && m.unit !== 'tablet' ? m.unit : 'tabs'})` : ''}
                        </span>
                      </div>
                    </div>
                    <span className={`status-badge ${isSelected ? 'approved' : 'neutral'}`}>
                      {isSelected ? 'Inspecting' : 'Select'}
                    </span>
                  </div>
                )
              })}
            </div>

            <div
              style={{
                display: 'grid',
                gap: 12,
                paddingTop: 14,
                borderTop: '1px solid var(--hairline)',
              }}
            >
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 13 }}>Copies of medicine labels</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={copies}
                  style={{ width: 76 }}
                  onChange={e =>
                    setCopies(Math.min(8, Math.max(1, +e.target.value || 1)))
                  }
                />
              </label>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  className="btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => window.print()}
                >
                  Print sticker sheet
                </button>
                <button
                  className="btn-ghost"
                  style={{ flex: 1 }}
                  onClick={() => window.print()}
                >
                  Save as PDF
                </button>
              </div>
              <small className="muted" style={{ lineHeight: 1.4 }}>
                Outputs <strong>1 prescription QR sticker</strong> plus {included.length * copies} medicine visual strip {included.length * copies === 1 ? 'label' : 'labels'} at 50 × 30 mm.
              </small>
            </div>
          </section>

          <section className="card-ivory">
            <p className="eyebrow">Linked patient plan ({plan.planId})</p>
            <h3 style={{ marginBottom: 8 }}>What {plan.qrCodeId} opens</h3>
            <p className="muted" style={{ fontSize: 12.5, margin: '0 0 12px' }}>
              Scanning the single prescription QR code opens the complete approved plan containing all {plan.medicines.length} medicines:
            </p>
            <div style={{ display: 'grid', gap: 8 }}>
              {plan.medicines.map(m => (
                <div
                  key={`plan-${m.index}`}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: '#FFFFFF',
                    border: '1px solid var(--hairline)',
                    fontSize: 12.5,
                  }}
                >
                  <strong>
                    {m.name} {m.strength}
                  </strong>
                  <div className="muted">{m.spokenInstruction}</div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right column: Large detailed 50x30mm preview + 1:1 printable sheet */}
        <div>
          {selectedTarget === 'qr' || !selectedMed ? (
            <section className="studio-stage">
              <div className="studio-stage-head">
                <div>
                  <p className="eyebrow">Primary prescription QR · Scaled 50 × 30 mm preview</p>
                  <h2>{plan.prescriptionId} — Prescription QR Sticker</h2>
                </div>
                <span className="studio-qr-pill">
                  1 QR per prescription · {plan.qrCodeId}
                </span>
              </div>

              <div className="studio-zoom-frame">
                {/* Zero-visible-text primary prescription QR sticker */}
                <div
                  className="sticker-hero"
                  role="img"
                  aria-label={`50 by 30 mm primary prescription QR sticker for ${plan.prescriptionId} covering ${plan.medicines.length} medicines`}
                >
                  <div className="sticker-hero-symbols">
                    <div className="sticker-hero-plan-tokens">
                      {plan.medicines.map(m => (
                        <MedicineToken
                          key={`hero-tok-${m.index}`}
                          color={m.color}
                          shape={m.shape}
                          size={36}
                        />
                      ))}
                    </div>
                    <div className="sticker-hero-bottom">
                      <QuantityDots count={plan.medicines.length} color="#10272A" />
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" stroke="#10272A" strokeWidth="1.9" strokeLinejoin="round" />
                        <path d="M15.5 8.5a5 5 0 0 1 0 7" stroke="#10272A" strokeWidth="1.9" strokeLinecap="round" />
                        <path d="M18.8 5.5a9.5 9.5 0 0 1 0 13" stroke="#10272A" strokeWidth="1.9" strokeLinecap="round" />
                      </svg>
                    </div>
                  </div>

                  <div className="sticker-hero-qr">
                    <PrescriptionQR prescriptionId={plan.prescriptionId} url={planUrl ?? undefined} />
                  </div>
                </div>

                <div className="sticker-dims">
                  <span>50 mm × 30 mm primary QR sticker</span>
                  <span>·</span>
                  <span>Zero visible text</span>
                  <span>·</span>
                  <span>{planUrl ? 'Real QR (scan with a phone)' : 'Simulated QR (not scannable)'}</span>
                </div>
              </div>

              <div className="sticker-legend">
                <div className="legend-item">
                  <span>QR count</span>
                  <strong>1 per prescription</strong>
                </div>
                <div className="legend-item">
                  <span>Prescription</span>
                  <strong>{plan.prescriptionId}</strong>
                </div>
                <div className="legend-item">
                  <span>Medicines linked</span>
                  <strong>{plan.medicines.length} in plan</strong>
                </div>
                <div className="legend-item">
                  <span>QR identity</span>
                  <strong>{plan.qrCodeId}</strong>
                </div>
              </div>
            </section>
          ) : (
            <section className="studio-stage">
              <div className="studio-stage-head">
                <div>
                  <p className="eyebrow">Medicine strip visual label · Scaled 50 × 30 mm preview</p>
                  <h2>
                    {selectedMed.name} {selectedMed.strength}
                  </h2>
                </div>
                <span className="studio-qr-pill">
                  Visual label only · No QR code
                </span>
              </div>

              <div className="studio-zoom-frame">
                {/* Zero-visible-text visual-only medicine strip sticker (NO QR) */}
                <div
                  className="sticker-hero med-only"
                  style={{
                    borderColor:
                      selectedMed.color === '#F0E7DA'
                        ? '#10272A'
                        : selectedMed.color,
                  }}
                  role="img"
                  aria-label={`50 by 30 mm visual medicine label for ${selectedMed.name} with no QR code`}
                >
                  <div className="sticker-hero-symbols">
                    <div className="sticker-hero-top">
                      <MedicineToken
                        color={selectedMed.color}
                        shape={selectedMed.shape}
                        size={54}
                      />
                      <div className="sticker-times-row">
                        {([0, 1, 2, 3] as const).map(slot => (
                          <TimeOfDaySymbol
                            key={slot}
                            slot={slot}
                            active={selectedMed.timesActive[slot]}
                            size={30}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="sticker-hero-bottom">
                      <QuantityDots
                        count={+selectedMed.dose || 1}
                        color={selectedMed.color}
                      />
                      <span className="sticker-duration-dots" aria-hidden="true">
                        {Array.from(
                          { length: Math.min(7, Math.max(1, +selectedMed.duration || 1)) },
                          (_, d) => (
                            <span key={d} className="sticker-duration-dot" />
                          ),
                        )}
                      </span>
                      <FoodRelationSymbol food={selectedMed.food} size={28} />
                    </div>
                  </div>
                </div>

                <div className="sticker-dims">
                  <span>50 mm × 30 mm medicine strip label</span>
                  <span>·</span>
                  <span>Zero visible text</span>
                  <span>·</span>
                  <span>No duplicate QR (covered by {plan.qrCodeId})</span>
                </div>
              </div>

              <div className="sticker-legend">
                <div className="legend-item">
                  <span>Medicine</span>
                  <strong>{selectedMed.name}</strong>
                </div>
                <div className="legend-item">
                  <span>Schedule</span>
                  <strong>
                    {['Morning', 'Afternoon', 'Evening', 'Night']
                      .filter((_, idx) => selectedMed.timesActive[idx])
                      .join(' · ') || 'As directed'}
                  </strong>
                </div>
                <div className="legend-item">
                  <span>Dose &amp; Food</span>
                  <strong>
                    {selectedMed.dose} tab · {selectedMed.food} food
                  </strong>
                </div>
                <div className="legend-item">
                  <span>Duration</span>
                  <strong>{selectedMed.duration} days</strong>
                </div>
              </div>
            </section>
          )}

          <section className="card">
            <div className="card-head">
              <div>
                <p className="eyebrow">Print layout · 1:1 physical dimensions</p>
                <h2>
                  Sticker sheet (1 QR + {included.length * copies} visual{' '}
                  {included.length * copies === 1 ? 'label' : 'labels'})
                </h2>
                <p>
                  Only the first sticker holds <strong>{plan.qrCodeId}</strong> for {plan.prescriptionId}. Medicine strip labels display visual symbols only.
                </p>
              </div>
              <span className="status-badge approved">1 QR total</span>
            </div>

            <div className="sheet-preview-box">
              <div className="sheet">
                {/* Strictly ONE Prescription QR sticker on the sheet */}
                <motion.div
                  layout
                  className={`sticker sticker-qr-master ${selectedTarget === 'qr' ? 'is-selected' : ''}`}
                  onClick={() => setSelectedTarget('qr')}
                  title={`Primary Prescription QR ${plan.qrCodeId} (1 per prescription)`}
                >
                  <div className="sticker-left">
                    <div className="sticker-qr-tokens">
                      {plan.medicines.map(m => (
                        <MedicineToken
                          key={`sheet-tok-${m.index}`}
                          color={m.color}
                          shape={m.shape}
                          size={18}
                        />
                      ))}
                    </div>
                    <div className="sticker-left-bottom">
                      <QuantityDots count={plan.medicines.length} color="#10272A" />
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" stroke="#10272A" strokeWidth="2" strokeLinejoin="round" />
                        <path d="M16 8.5a5 5 0 0 1 0 7" stroke="#10272A" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                    </div>
                  </div>
                  <PrescriptionQR
                    url={planUrl ?? undefined}
                    prescriptionId={plan.prescriptionId}
                    className="sticker-qr-svg"
                  />
                </motion.div>

                {/* Visual-only medicine strip stickers (NO QR codes) */}
                {included.flatMap(m =>
                  Array.from({ length: copies }, (_, c) => (
                    <motion.div
                      layout
                      key={`${m.index}-${c}`}
                      className={`sticker ${selectedTarget === m.index ? 'is-selected' : ''}`}
                      style={{
                        borderColor:
                          m.color === '#F0E7DA' ? '#10272A' : m.color,
                      }}
                      onClick={() => setSelectedTarget(m.index)}
                      title={`${m.name} ${m.strength} · Visual strip label (no QR)`}
                    >
                      <div className="sticker-left">
                        <div className="sticker-left-top">
                          <MedicineToken
                            color={m.color}
                            shape={m.shape}
                            size={24}
                          />
                          <div className="sticker-times">
                            {([0, 1, 2, 3] as const).map(slot => (
                              <TimeOfDaySymbol
                                key={slot}
                                slot={slot}
                                active={m.timesActive[slot]}
                                size={15}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="sticker-left-bottom">
                          <QuantityDots count={+m.dose || 1} color={m.color} />
                          <FoodRelationSymbol food={m.food} size={15} />
                        </div>
                      </div>
                    </motion.div>
                  )),
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  )
}

/* =========================================================
   PATIENT PLANS — Readable Table + Separated Side Inspector
   ========================================================= */
export function Plans({ approved, resolved, meds }: Store) {
  const unresolved = countUnresolved(resolved)
  const rows = getPrescriptionRecords(approved, unresolved, meds.length)
  const [selectedId, setSelectedId] = useState<string>(rows[0].id)
  const [tab, setTab] = useState<'Details' | 'Adherence' | 'Alerts'>('Details')

  const active = rows.find(r => r.id === selectedId) ?? rows[0]

  const selectRow = (
    rec: PrescriptionRecord,
    nextTab: 'Details' | 'Adherence' | 'Alerts',
  ) => {
    setSelectedId(rec.id)
    setTab(nextTab)
  }

  return (
    <div className="plans-layout">
      <section className="card scroll" style={{ marginBottom: 0 }}>
        <div className="card-head">
          <div>
            <p className="eyebrow">Active &amp; archived plans</p>
            <h2>Patient medication plans</h2>
            <p>
              Select any patient plan to inspect details, adherence, and caregiver alerts without obscuring the table.
            </p>
          </div>
          <span className="status-badge neutral">{rows.length} patient records</span>
        </div>

        <table className="plans-table">
          <thead>
            <tr>
              <th>Patient</th>
              <th>Language</th>
              <th>Meds</th>
              <th>Created</th>
              <th>Plan status</th>
              <th>Stickers</th>
              <th>Adherence</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(x => {
              const isSelected = x.id === active.id
              return (
                <tr
                  key={x.id}
                  className={isSelected ? 'plans-row-active' : ''}
                  onClick={() => setSelectedId(x.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <th>
                    <div>{x.patient}</div>
                    <small className="muted" style={{ fontWeight: 500 }}>
                      {x.id}
                    </small>
                  </th>
                  <td className="nowrap">{L[x.lang].label}</td>
                  <td className="nowrap">{x.count}</td>
                  <td className="nowrap">{x.date}</td>
                  <td className="nowrap">
                    <span
                      className={`status-badge ${
                        x.status === 'Approved'
                          ? 'approved'
                          : x.status === 'Review'
                            ? 'review'
                            : 'pending'
                      }`}
                    >
                      {x.status === 'Approved'
                        ? '✓ Active'
                        : x.status === 'Review'
                          ? '⚑ Review'
                          : '◷ Pending'}
                    </span>
                  </td>
                  <td className="nowrap">
                    {x.id === 'RX-1042' && approved ? (
                      <Link
                        className="status-badge approved"
                        to="/stickers"
                        style={{ textDecoration: 'none' }}
                        onClick={e => e.stopPropagation()}
                      >
                        Ready →
                      </Link>
                    ) : (
                      <span className="status-badge neutral">{x.stickerStatus}</span>
                    )}
                  </td>
                  <td className="nowrap">
                    {x.adherence ? (
                      <div className="adherence-cell">
                        <div className="progress-track">
                          <div
                            className={`progress-fill ${x.adherence >= 80 ? 'mint' : 'coral'}`}
                            style={{ width: `${x.adherence}%` }}
                          />
                        </div>
                        <span>{x.adherence}%</span>
                      </div>
                    ) : (
                      <span className="muted">No data</span>
                    )}
                  </td>
                  <td className="nowrap" onClick={e => e.stopPropagation()}>
                    <div className="inline-actions">
                      <button
                        className="btn-sm"
                        aria-pressed={isSelected}
                        onClick={() => selectRow(x, x.alert ? 'Alerts' : 'Details')}
                      >
                        {isSelected ? 'Viewing' : 'Inspect'}
                        {x.alert ? ' ▲' : ''}
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      <aside
        className="card inspector-panel"
        style={{
          position: 'sticky',
          top: 24,
          height: 'auto',
          background: 'var(--white)',
          color: 'var(--teal)',
          border: '1px solid rgba(16, 39, 42, 0.12)',
          borderRadius: 16,
          padding: 22,
        }}
        aria-label="Selected patient plan inspector"
      >
        <div className="card-head" style={{ marginBottom: 4 }}>
          <div>
            <p className="eyebrow">Plan inspector · {active.id}</p>
            <h2>Patient {active.patient}</h2>
          </div>
          <span
            className={`status-badge ${
              active.status === 'Approved'
                ? 'approved'
                : active.status === 'Review'
                  ? 'review'
                  : 'pending'
            }`}
          >
            {active.status}
          </span>
        </div>

        <div className="inspector-tabs">
          {(['Details', 'Adherence', 'Alerts'] as const).map(t => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
            >
              {t}
              {t === 'Alerts' && active.alert ? ' ▲' : ''}
            </button>
          ))}
        </div>

        {tab === 'Details' && (
          <div style={{ display: 'grid', gap: 12, fontSize: 13 }}>
            <div className="card-ivory" style={{ marginBottom: 0, padding: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <span className="eyebrow">Prescription</span>
                  <div><strong>{active.id}</strong></div>
                </div>
                <div>
                  <span className="eyebrow">Single QR ID</span>
                  <div><strong>{active.qrCodeId}</strong></div>
                </div>
                <div>
                  <span className="eyebrow">Language</span>
                  <div>{L[active.lang].label}</div>
                </div>
                <div>
                  <span className="eyebrow">Created</span>
                  <div>{active.date}</div>
                </div>
                <div>
                  <span className="eyebrow">Medicines</span>
                  <div>{active.count} medicines</div>
                </div>
                <div>
                  <span className="eyebrow">Stickers</span>
                  <div>{active.stickerStatus}</div>
                </div>
              </div>
            </div>

            {active.id === 'RX-1042' && (
              <div>
                <p className="eyebrow">Approved plan contents</p>
                <div style={{ display: 'grid', gap: 8 }}>
                  {meds.map((m, idx) => (
                    <div
                      key={`${m.name}-${idx}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 10,
                        border: '1px solid var(--hairline)',
                      }}
                    >
                      <MedicineToken color={m.color} shape={m.shape} size={22} />
                      <div>
                        <strong>
                          {m.name} {m.strength}
                        </strong>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {m.frequency} · {m.food} food · {m.duration} days
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              {active.id === 'RX-1042' ? (
                approved ? (
                  <Link className="btn btn-primary" to="/stickers">
                    Open Sticker Studio
                  </Link>
                ) : (
                  <Link
                    className="btn btn-primary"
                    to={unresolved > 0 ? '/verify' : '/approve'}
                  >
                    {unresolved > 0 ? 'Resolve in Verification' : 'Complete approval'}
                  </Link>
                )
              ) : (
                <Link className="btn btn-ghost" to="/history">
                  View in History
                </Link>
              )}
            </div>
          </div>
        )}

        {tab === 'Adherence' && (
          <div style={{ fontSize: 13 }}>
            {active.adherence ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span className="muted">Recorded dose confirmations</span>
                  <strong>{active.adherence}%</strong>
                </div>
                <div className="progress-track" style={{ height: 10, marginBottom: 12 }}>
                  <div
                    className={`progress-fill ${active.adherence >= 80 ? 'mint' : 'coral'}`}
                    style={{ width: `${active.adherence}%` }}
                  />
                </div>
                <p className="muted" style={{ margin: 0 }}>
                  {active.adherence}% of scheduled sample doses have been marked taken by the patient or caregiver.
                </p>
              </>
            ) : (
              <div className="card-ivory" style={{ marginBottom: 0, padding: 14 }}>
                <p className="muted" style={{ margin: 0 }}>
                  No doses recorded yet for {active.patient}. Adherence tracking begins once the patient scans {active.qrCodeId}.
                </p>
              </div>
            )}
          </div>
        )}

        {tab === 'Alerts' && (
          <div style={{ fontSize: 13 }}>
            {active.alert ? (
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'rgba(255, 150, 123, 0.2)',
                  border: '1px solid rgba(196, 67, 36, 0.3)',
                }}
              >
                <strong style={{ color: '#7A230D', display: 'block', marginBottom: 4 }}>
                  ▲ Caregiver adherence alert
                </strong>
                <p style={{ margin: 0 }}>{active.alert}</p>
              </div>
            ) : (
              <div className="card-ivory" style={{ marginBottom: 0, padding: 14 }}>
                <p className="muted" style={{ margin: 0 }}>
                  No caregiver alerts for {active.patient}.
                </p>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  )
}

/* =========================================================
   HISTORY
   ========================================================= */
export function History({ approved, meds, resolved }: Store) {
  const [q, setQ] = useState('')
  const [st, setSt] = useState('')
  const [lg, setLg] = useState('')
  const [from, setF] = useState('')
  const [asc, setA] = useState(false)
  const [sel, setSel] = useState<PrescriptionRecord | null>(null)

  const unresolved = countUnresolved(resolved)
  const rows = getPrescriptionRecords(approved, unresolved, meds.length)
    .filter(
      x =>
        (x.id + x.patient).toLowerCase().includes(q.toLowerCase()) &&
        (!st || x.status === st) &&
        (!lg || x.lang === lg) &&
        x.date >= from,
    )
    .sort((a, b) => (asc ? 1 : -1) * a.date.localeCompare(b.date))

  return (
    <section className="card scroll">
      <div className="card-head">
        <div>
          <p className="eyebrow">Audit log</p>
          <h2>Prescription history</h2>
        </div>
        <span className="status-badge neutral">{rows.length} matching records</span>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          alignItems: 'center',
          marginBottom: 16,
        }}
      >
        <input
          placeholder="Search RX ID or patient"
          value={q}
          onChange={e => setQ(e.target.value)}
        />
        <select aria-label="Status" value={st} onChange={e => setSt(e.target.value)}>
          <option value="">All statuses</option>
          {(['Approved', 'Pending', 'Review'] as const).map(s => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select aria-label="Language" value={lg} onChange={e => setLg(e.target.value)}>
          <option value="">All languages</option>
          {(Object.keys(L) as Lang[]).map(k => (
            <option key={k} value={k}>
              {L[k].label}
            </option>
          ))}
        </select>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <span className="muted">From</span>
          <input type="date" value={from} onChange={e => setF(e.target.value)} />
        </label>
        <button className="btn-ghost" onClick={() => setA(!asc)}>
          Date {asc ? '↑' : '↓'}
        </button>
      </div>

      <table>
        <thead>
          <tr>
            <th>Prescription</th>
            <th>Patient</th>
            <th>Date</th>
            <th>Language</th>
            <th>Single QR</th>
            <th>Status</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(x => (
            <tr key={x.id}>
              <th>{x.id}</th>
              <td className="nowrap">{x.patient}</td>
              <td className="nowrap">{x.date}</td>
              <td className="nowrap">{L[x.lang].label}</td>
              <td className="nowrap">{x.qrCodeId}</td>
              <td className="nowrap">
                <span
                  className={`status-badge ${
                    x.status === 'Approved'
                      ? 'approved'
                      : x.status === 'Review'
                        ? 'review'
                        : 'pending'
                  }`}
                >
                  {x.status}
                </span>
              </td>
              <td className="nowrap">
                <button className="btn-sm" onClick={() => setSel(x)}>
                  Open
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {!rows.length && (
        <div className="card-ivory" style={{ marginTop: 14, textAlign: 'center' }}>
          <p className="muted" style={{ margin: '0 0 10px' }}>
            No prescriptions match your active filters.
          </p>
          <button
            className="btn-sm"
            onClick={() => {
              setQ('')
              setSt('')
              setLg('')
              setF('')
            }}
          >
            Clear filters
          </button>
        </div>
      )}

      <Drawer open={!!sel} close={() => setSel(null)}>
        {sel && (
          <>
            <p className="eyebrow">Audit record</p>
            <h2 style={{ marginBottom: 8 }}>{sel.id}</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Patient {sel.patient} · Received {sel.date} · Readers run.{' '}
              {sel.status === 'Approved'
                ? 'Pharmacist approved.'
                : 'Awaiting pharmacist approval.'}
            </p>
            <p style={{ fontSize: 13 }}>
              Prescription QR identity: <strong>{sel.qrCodeId}</strong>
            </p>
            {sel.id !== 'RX-1042' ? (
              <p className="muted">
                No per-field reader detail is stored for this illustrative record.
              </p>
            ) : (
              <>
                <h3 style={{ marginTop: 18, marginBottom: 10 }}>
                  Reader comparison and corrections
                </h3>
                {meds.map((m, i) =>
                  FIELDS.filter(
                    f =>
                      new Set([GEMINI[i][f], ADAPTION[i][f], RULES[i][f]]).size > 1 ||
                      m[f] !== GEMINI[i][f],
                  ).map(f => (
                    <div
                      key={i + f}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        background: '#FFFFFF',
                        border: '1px solid var(--hairline)',
                        marginBottom: 10,
                        fontSize: 13,
                      }}
                    >
                      <strong>
                        {m.name} · {f}
                      </strong>
                      <div className="muted" style={{ marginTop: 4 }}>
                        Gemini: {GEMINI[i][f]} · Adaption: {ADAPTION[i][f]} · Rules: {RULES[i][f]}
                      </div>
                      <div style={{ marginTop: 4 }}>
                        {resolved.includes(`${i}.${f}`)
                          ? 'Pharmacist confirmed: '
                          : 'Current value: '}
                        <strong>{m[f]}</strong>
                      </div>
                    </div>
                  )),
                )}
              </>
            )}
          </>
        )}
      </Drawer>
    </section>
  )
}

/* =========================================================
   ANALYTICS & REPORTS — Refined Charts + Readable Comparison
   ========================================================= */
const ANALYTICS_VOLUME = [
  { label: 'Week 1', short: 'W1', count: 22 },
  { label: 'Week 2', short: 'W2', count: 31 },
  { label: 'Week 3', short: 'W3', count: 28 },
  { label: 'Week 4', short: 'W4', count: 40 },
  { label: 'Week 5', short: 'W5', count: 48 },
]

const COMPARISON_SYSTEMS = [
  'Rules only',
  'Base open model',
  'Gemini zero-shot',
  'Gemini few-shot',
  'Adaption fine-tuned',
  'Adaption + Gemini gate',
]

export function Analytics() {
  const kpis: Array<{
    label: string
    value: string
    tone: 'teal' | 'mint' | 'coral' | 'amber'
    meta: string
  }> = [
    { label: 'Processed', value: '48', tone: 'teal', meta: 'Sample cohort' },
    { label: 'Reader agreement', value: '86%', tone: 'mint', meta: 'Three-reader consensus' },
    { label: 'Discrepancy rate', value: '14%', tone: 'coral', meta: 'Escalated to review' },
    { label: 'Manual review', value: '15%', tone: 'amber', meta: 'Pharmacist-edited' },
    { label: 'Approval rate', value: '85%', tone: 'mint', meta: 'Signed off & issued' },
    { label: 'Avg. processing', value: '6.2 s', tone: 'teal', meta: 'Simulated pipeline' },
  ]

  const languages = [
    { name: 'English', pct: 40, tone: 'teal' },
    { name: 'Hindi', pct: 33, tone: 'mint' },
    { name: 'Tamil', pct: 27, tone: 'amber' },
  ]

  return (
    <>
      <div className="overview-intro">
        <span>Operational figures are illustrative sample data. Evaluation metrics remain marked “Not yet measured” until benchmark runs complete.</span>
      </div>

      <div className="kpi-grid">
        {kpis.map(k => (
          <div className={`kpi-tile tone-${k.tone}`} key={k.label}>
            <div className="kpi-top">
              <span className="kpi-label">{k.label}</span>
              <span className="kpi-dot" aria-hidden="true" />
            </div>
            <strong className="kpi-value">{k.value}</strong>
            <span className="kpi-meta">{k.meta}</span>
          </div>
        ))}
      </div>

      <div className="analytics-grid">
        <section className="card" style={{ marginBottom: 0 }}>
          <div className="card-head">
            <div>
              <p className="eyebrow">Volume trend</p>
              <h2>Weekly prescription volume</h2>
              <p>5-week illustrative intake growth (22 → 48 prescriptions/week)</p>
            </div>
            <span className="status-badge approved">+118% vs W1</span>
          </div>

          <div className="chart-wrap">
            <div className="chart-plot" role="img" aria-label="Weekly prescription volume chart">
              <div className="chart-yaxis" aria-hidden="true">
                <span>60</span>
                <span>40</span>
                <span>20</span>
                <span>0</span>
              </div>
              <div className="chart-bars-area">
                <div className="chart-gridline" style={{ bottom: '100%' }} />
                <div className="chart-gridline" style={{ bottom: '66.667%' }} />
                <div className="chart-gridline" style={{ bottom: '33.333%' }} />
                {ANALYTICS_VOLUME.map((w, idx) => (
                  <div className="chart-col" key={w.short} title={`${w.label}: ${w.count} prescriptions`}>
                    <motion.div
                      className={`chart-bar ${idx === ANALYTICS_VOLUME.length - 1 ? 'accent' : ''}`}
                      initial={{ height: 0 }}
                      animate={{ height: `${Math.round((w.count / 60) * 100)}%` }}
                      transition={{ duration: 0.45, delay: idx * 0.05 }}
                    >
                      <span className="chart-val">{w.count}</span>
                    </motion.div>
                    <span className="chart-xlabel">{w.short}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="card" style={{ marginBottom: 0 }}>
          <div className="card-head">
            <div>
              <p className="eyebrow">Patient output</p>
              <h2>Language distribution</h2>
              <p>Share of generated multilingual voice &amp; visual plans</p>
            </div>
          </div>

          <div className="agreement-list" style={{ marginTop: 12 }}>
            {languages.map(lang => (
              <div className="agreement-row" key={lang.name}>
                <div className="agreement-row-top">
                  <span>{lang.name}</span>
                  <strong>{lang.pct}%</strong>
                </div>
                <div className="progress-track" style={{ height: 10 }}>
                  <div
                    className={`progress-fill ${lang.tone}`}
                    style={{ width: `${lang.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="card-ivory" style={{ marginTop: 18, marginBottom: 0, padding: 14 }}>
            <p className="eyebrow">QR architecture</p>
            <p style={{ margin: 0, fontSize: 13 }}>
              Strict <strong>1:1:1</strong> binding — every prescription produces one unified patient plan and one unique QR code across all strip stickers.
            </p>
          </div>
        </section>
      </div>

      <section className="card scroll">
        <div className="card-head">
          <div>
            <p className="eyebrow">Model benchmark</p>
            <h2>Six-system comparison</h2>
            <p>Not yet measured. Results will populate here once formal clinical evaluation runs complete.</p>
          </div>
          <span className="status-badge pending">Not yet measured</span>
        </div>

        <table className="comp-table">
          <thead>
            <tr>
              <th>System</th>
              <th>Field exact</th>
              <th>Line exact</th>
              <th>Silent-wrong</th>
              <th>Flag precision</th>
              <th>EN / HI / TA</th>
            </tr>
          </thead>
          <tbody>
            {COMPARISON_SYSTEMS.map(sys => (
              <tr key={sys}>
                <th>{sys}</th>
                <td className="comp-pending-cell">Not yet measured</td>
                <td className="comp-pending-cell">Not yet measured</td>
                <td className="comp-pending-cell">Not yet measured</td>
                <td className="comp-pending-cell">Not yet measured</td>
                <td className="comp-pending-cell">Not yet measured</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}

/* =========================================================
   SETTINGS
   ========================================================= */
export function Settings({
  prefs,
  setPrefs,
}: {
  prefs: Prefs
  setPrefs: (p: Prefs) => void
}) {
  return (
    <div className="analytics-grid">
      <section className="card" style={{ marginBottom: 0 }}>
        <p className="eyebrow">Workspace identity</p>
        <h2 style={{ marginBottom: 14 }}>Profile and pharmacy</h2>
        <div style={{ display: 'grid', gap: 14 }}>
          {(['name', 'pharmacy'] as const).map(k => (
            <label key={k} style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontWeight: 600, fontSize: 13 }}>
                {k === 'name' ? 'Pharmacist name' : 'Pharmacy name'}
              </span>
              <input
                value={prefs[k]}
                onChange={e => setPrefs({ ...prefs, [k]: e.target.value })}
              />
            </label>
          ))}
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>Default voice language</span>
            <select
              value={prefs.lang}
              onChange={e => setPrefs({ ...prefs, lang: e.target.value as Lang })}
            >
              {(Object.keys(L) as Lang[]).map(k => (
                <option key={k} value={k}>
                  {L[k].label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="card" style={{ marginBottom: 0 }}>
        <p className="eyebrow">Preferences</p>
        <h2 style={{ marginBottom: 14 }}>Display and accessibility</h2>
        <div style={{ display: 'grid', gap: 12 }}>
          {(
            [
              ['safe', 'Colour-blind safe discrepancy patterns'],
              ['grey', 'Greyscale verification mode'],
              ['calm', 'Reduced motion'],
              ['notify', 'Show Overview attention notices'],
            ] as const
          ).map(([k, t]) => (
            <label
              key={k}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--ivory)',
                border: '1px solid var(--hairline)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={prefs[k]}
                onChange={e => setPrefs({ ...prefs, [k]: e.target.checked })}
              />
              <span>{t}</span>
            </label>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 14, marginBottom: 0, fontSize: 12 }}>
          Settings persist in memory for the current session.
        </p>
      </section>
    </div>
  )
}
