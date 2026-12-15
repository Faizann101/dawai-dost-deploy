import { createRoot } from 'react-dom/client'
import { Component, useState, useEffect } from 'react'
import { HashRouter, NavLink, Navigate, Route, Routes, useLocation, Link } from 'react-router-dom'
import { motion, MotionConfig } from 'framer-motion'
import { GEMINI, Med, Lang, countUnresolved, setLiveOpen } from './data'
import type { ReviewState } from './api'
import { api, patientUrl } from './api'
import { medsFromReview, openCount } from './live'
import PatientPage from './Patient'
import { NavIcon, NavKey } from './symbols'
import { Overview, Intake, Verify, Approve, Voice } from './pages'
import Mission from './Mission'
import { Stickers, Plans, History, Analytics, Settings } from './More'
import LandingPage from './landing/LandingPage.jsx'
import './app.css'

type NavItem = { to: string; icon: NavKey; label: string; group: string }

const NAV: NavItem[] = [
  { to: '/dashboard', icon: 'overview', label: 'Overview', group: 'Clinical workflow' },
  { to: '/new', icon: 'new', label: 'New prescription', group: 'Clinical workflow' },
  { to: '/verify', icon: 'verify', label: 'Verification', group: 'Clinical workflow' },
  { to: '/approve', icon: 'approve', label: 'Read-back & approval', group: 'Clinical workflow' },
  { to: '/voice', icon: 'voice', label: 'Language & voice', group: 'Patient output' },
  { to: '/stickers', icon: 'stickers', label: 'Sticker Studio', group: 'Patient output' },
  { to: '/mission', icon: 'mission', label: 'Medicine Mission', group: 'Patient output' },
  { to: '/plans', icon: 'plans', label: 'Patient plans', group: 'Operations' },
  { to: '/history', icon: 'history', label: 'History', group: 'Operations' },
  { to: '/analytics', icon: 'analytics', label: 'Analytics', group: 'Operations' },
  { to: '/settings', icon: 'settings', label: 'Settings', group: 'Operations' },
]

const GROUPS = ['Clinical workflow', 'Patient output', 'Operations'] as const

export type Store = {
  meds: Med[]
  setMeds: (m: Med[]) => void
  resolved: string[]
  resolve: (k: string) => void
  approved: boolean
  approve: () => void
  revision: number
  // Live prescription from the backend (null = the built-in sample prescription)
  review: ReviewState | null
  setReview: (r: ReviewState | null) => void
  rxId: string
  planUrl: string | null
  unresolved: number
}

export type Prefs = {
  name: string
  pharmacy: string
  lang: Lang
  safe: boolean
  grey: boolean
  calm: boolean
  notify: boolean
}

function App() {
  const [prefs, setPrefs] = useState<Prefs>({
    name: 'Demo pharmacist',
    pharmacy: 'Dawai Dost Pharmacy',
    lang: 'en',
    safe: false,
    grey: false,
    calm: false,
    notify: true,
  })
  const [meds, setMedsState] = useState<Med[]>(GEMINI)
  const [resolved, setResolved] = useState<string[]>([])
  const [approved, setApproved] = useState(false)
  const [revision, setRevision] = useState(1)
  const [mini, setMini] = useState(false)
  const [review, setReviewState] = useState<ReviewState | null>(null)
  const [lostReview, setLostReview] = useState('')
  const { pathname } = useLocation()

  useEffect(() => () => window.speechSynthesis?.cancel(), [pathname])

  // Survive a page refresh: remember which prescription is open and reload it from the server.
  useEffect(() => {
    let saved: string | null = null
    try {
      saved = sessionStorage.getItem('dd-review')
    } catch {}
    if (saved)
      api.get(saved).then(setReviewState).catch(e => {
        // The backend keeps open prescriptions in memory: after a restart this one is gone. Say so,
        // instead of quietly showing the demo prescription (whose voice is the browser's, not ElevenLabs).
        setLostReview(`RX-${saved} is no longer open on the server (${(e as Error).message || 'not reachable'}). ` +
          'If you restarted run_api.py, upload the prescription again. Until then these screens show the demo prescription.')
        try { sessionStorage.removeItem('dd-review') } catch {}
      })
  }, [])
  useEffect(() => {
    try {
      if (review) sessionStorage.setItem('dd-review', review.review_id)
    } catch {}
  }, [review?.review_id])

  // Is the live Adaption model (Kaggle GPU) answering? Checked every minute for the badge.
  const [adaptionLive, setAdaptionLive] = useState<boolean | null>(null)
  useEffect(() => {
    let on = true
    const check = () => api.adaption().then(r => on && setAdaptionLive(r.reachable)).catch(() => on && setAdaptionLive(null))
    check()
    const t = setInterval(check, 60000)
    return () => {
      on = false
      clearInterval(t)
    }
  }, [])

  // Live prescription: open items and approval come from the backend's review.
  setLiveOpen(review ? openCount(review) : null)
  const unresolved = review ? openCount(review) : countUnresolved(resolved)
  // Approval is only valid when zero discrepancies remain unresolved
  const effectivelyApproved = review ? review.approved : approved && unresolved === 0
  const liveMeds = review ? medsFromReview(review) : null
  const rxId = review ? `RX-${review.review_id}` : 'RX-1042'
  // The QR opens the standalone patient app at the address the backend recorded (this computer's
  // Wi-Fi address, so a phone can open it). Older plans without one use this site's #/p page.
  const planUrl = review?.plan_id ? review.approved_plan?.qr_url ?? patientUrl(review.plan_id) : null

  const store: Store = {
    meds: liveMeds ?? meds,
    review,
    setReview: r => setReviewState(r),
    rxId,
    planUrl,
    unresolved,
    setMeds: m => {
      setMedsState(m)
      setApproved(false)
    },
    resolved,
    resolve: k => setResolved(r => [...new Set([...r, k])]),
    approved: effectivelyApproved,
    approve: () => {
      if (countUnresolved(resolved) === 0) {
        setApproved(true)
        setRevision(v => v + 1)
      }
    },
    revision,
  }

  // Patient page (opened from the QR sticker): full-screen, zero text, no pharmacist chrome
  if (pathname.startsWith('/p/')) {
    return <PatientPage planId={decodeURIComponent(pathname.slice(3))} />
  }

  // Landing page at "/" — full-bleed editorial brand experience
  if (pathname === '/') {
    return <LandingPage dashboardPath="#/dashboard" />
  }

  const currentNav = NAV.find(n => n.to === pathname) ?? NAV[0]

  const gate = (el: JSX.Element) =>
    effectivelyApproved ? (
      el
    ) : (
      <div className="card">
        <p className="eyebrow">Safety gate</p>
        <h2>Pharmacist approval required</h2>
        <p className="muted">
          {unresolved > 0
            ? `${unresolved} reader ${unresolved === 1 ? 'discrepancy remains' : 'discrepancies remain'} unresolved on ${rxId}. Resolve all discrepancies and complete read-back before generating voice plans or QR stickers.`
            : `All reader discrepancies are resolved. Complete read-back and approve ${rxId} to unlock patient output and its prescription-level QR code.`}
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
          <Link className="btn btn-primary" to={unresolved > 0 ? '/verify' : '/approve'}>
            {unresolved > 0 ? 'Open verification' : 'Open read-back & approval'}
          </Link>
          <Link className="btn btn-ghost" to="/dashboard">
            Return to overview
          </Link>
        </div>
      </div>
    )

  const headerStatus = effectivelyApproved
    ? { cls: 'approved', text: `${rxId} · Approved`, to: '/stickers' }
    : unresolved > 0
      ? {
          cls: 'review',
          text: `${rxId} · ${unresolved} ${unresolved === 1 ? 'item' : 'items'} to review`,
          to: '/verify',
        }
      : { cls: 'pending', text: `${rxId} · Pending approval`, to: '/approve' }

  return (
    <MotionConfig reducedMotion={prefs.calm ? 'always' : 'user'}>
      <div
        className={[
          'shell',
          mini && 'mini',
          prefs.safe && 'safe',
          prefs.grey && 'grey',
          prefs.calm && 'calm',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {lostReview && !review && (
          <div role="alert" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 1000, background: '#7a2e12', color: '#fff',
            padding: '8px 14px', fontSize: 13.5, display: 'flex', gap: 12, alignItems: 'center' }}>
            <span style={{ flex: 1 }}>⚠ {lostReview}</span>
            <button className="btn-sm" onClick={() => setLostReview('')}>Dismiss</button>
          </div>
        )}
        <aside aria-label="Primary navigation">
          <div className="brand-row">
            <button
              type="button"
              className="brand-btn"
              onClick={() => setMini(!mini)}
              aria-label="Toggle sidebar"
              title={mini ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <span className="brand-mark" aria-hidden="true">
                ✚
              </span>
              <span className="brand-text">
                <strong>Dawai Dost</strong>
                <span>Pharmacist</span>
              </span>
            </button>
          </div>

          {GROUPS.map(group => (
            <div className="nav-group" key={group}>
              <div className="nav-label">{group}</div>
              {NAV.filter(n => n.group === group).map(n => (
                <NavLink key={n.to} to={n.to} end title={n.label}>
                  {pathname === n.to && <motion.i layoutId="active-nav" />}
                  <b>
                    <NavIcon name={n.icon} />
                  </b>
                  <span>{n.label}</span>
                </NavLink>
              ))}
            </div>
          ))}

          <div className="side-footer">
            <strong>{prefs.name}</strong>
            <span>{prefs.pharmacy}</span>
            <span>{review ? 'Live prescription' : 'Sample prescription (no upload yet)'}</span>
            <span
              title={adaptionLive ? 'The fine-tuned Adaption model is running on a GPU and reads every prescription live.'
                : 'The Adaption GPU is off. Gemini and the rules parser still read everything; sample prescriptions use saved Adaption answers.'}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4 }}
            >
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: adaptionLive ? '#70D2BE' : '#FF967B' }} />
              {adaptionLive === null ? 'Adaption: checking…' : adaptionLive ? 'Adaption model: live' : 'Adaption model: offline'}
            </span>
            <Link className="side-landing-link" to="/">
              ← Landing page
            </Link>
          </div>
        </aside>

        <main>
          <header className="page-header">
            <div>
              <div className="page-eyebrow">
                {currentNav.group} · {prefs.pharmacy}
              </div>
              <h1>{currentNav.label}</h1>
            </div>
            <Link className={`rx-pill ${headerStatus.cls}`} to={headerStatus.to}>
              <span className="rx-pill-dot" aria-hidden="true" />
              <span>{headerStatus.text}</span>
            </Link>
          </header>

          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            <Routes>
              <Route
                path="/dashboard"
                element={<Overview {...store} notify={prefs.notify} />}
              />
              <Route path="/new" element={<Intake {...store} />} />
              <Route path="/verify" element={<Verify {...store} />} />
              <Route path="/approve" element={<Approve {...store} />} />
              <Route
                path="/voice"
                element={gate(<Voice {...store} lang={prefs.lang} />)}
              />
              <Route path="/mission" element={gate(<Mission {...store} />)} />
              <Route
                path="/stickers"
                element={gate(<Stickers {...store} lang={prefs.lang} />)}
              />
              <Route path="/plans" element={<Plans {...store} />} />
              <Route path="/history" element={<History {...store} />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route
                path="/settings"
                element={<Settings prefs={prefs} setPrefs={setPrefs} />}
              />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </motion.div>
        </main>
      </div>
    </MotionConfig>
  )
}

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, fontFamily: 'system-ui, sans-serif', color: '#10272A' }}>
          <h2>Unable to render view</h2>
          <p>{this.state.error.message}</p>
        </div>
      )
    }
    return this.props.children
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <HashRouter>
      <App />
    </HashRouter>
  </AppErrorBoundary>,
)
