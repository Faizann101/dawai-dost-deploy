import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import translations, { buildDoseSpeech, getMedSpeechLabel } from './data/i18n';
import { patient, history, currentSlot } from './data/mock';
import { api, load, save, clearKey, recordDose, voiceController, setAudioResolver } from './services';
import { setVisual } from './services/visual';
import { backend, planIdFrom, planIdFromLocation, planToMeds, syncLog, voiceUrl } from './services/backend';
import {
  getDayKey,
  makeDoseKey,
  getDoseStatus,
  isDoseLocked,
  buildTodaySchedule,
} from './utils/schedule';
import { WelcomeScreen } from './components/WelcomeScreen';
import { QrScanner } from './components/QrScanner';
import { PatientHome } from './components/PatientHome';
import { DoseSheet } from './components/DoseSheet';
import { HistoryView } from './components/HistoryView';
import { CaregiverView } from './components/CaregiverView';
import { SettingsView } from './components/SettingsView';
import { BottomNav } from './components/BottomNav';

// ?mock=1 (or VITE_MOCK=1) keeps the old built-in sample prescription for UI work with no backend.
const MOCK =
  import.meta.env.VITE_MOCK === '1' ||
  (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mock') === '1');
// Deployed together (one site): the caregiver app lives at /caregiver/ next to this one.
const CAREGIVER_APP_URL = (() => {
  const v = import.meta.env.VITE_CAREGIVER_APP_URL || (import.meta.env.DEV ? '' : '../caregiver/');
  try {
    return v ? new URL(v, window.location.href).href : '';
  } catch {
    return v;
  }
})();
const SYNC_EVERY_MS = 60000;

function loadInitialUser() {
  const stored = load('user', null);
  if (!stored) return null;
  return { ...patient, ...stored, lang: stored.lang || patient.lang || 'en' };
}

function loadInitialLog(meds) {
  const stored = load('log', null);
  if (!stored || typeof stored !== 'object') return history();
  const validIds = new Set(meds.map((m) => m.id));
  const hasCurrentEntries = Object.keys(stored).some((k) => {
    const parts = k.split('|');
    return parts.length === 3 && validIds.has(parts[1]);
  });
  return hasCurrentEntries ? stored : history();
}

function initialPlanId() {
  const fromUrl = planIdFromLocation();
  if (fromUrl) {
    save('plan_id', fromUrl);
    return fromUrl;
  }
  return load('plan_id', null);
}

export default function App() {
  // ---- Live plan (from the pharmacist's QR) or the mock sample -------------------------------
  const [planId, setPlanId] = useState(() => (MOCK ? null : initialPlanId()));
  const [plan, setPlan] = useState(() => (planId ? backend.cachedPlan(planId) : null));
  const [planState, setPlanState] = useState(planId ? 'loading' : 'none'); // none | loading | ok | offline | missing
  const meds = useMemo(() => (MOCK ? api.getPlan() : plan ? planToMeds(plan) : []), [plan]);
  const caregiver = api.getCaregiver();
  // Icons: draw exactly the set stored in the approved plan (mock mode: the components' own art).
  setVisual(MOCK ? null : plan?.visual);
  const logKey = MOCK ? 'log' : `log_${planId}`;

  const [user, setUser] = useState(() => (MOCK ? loadInitialUser() : null));
  const [cfg, setCfg] = useState(() =>
    load('cfg', {
      auto: false,
      slow: false,
      notify: false,
      demo: false,
      phone: '',
      lang: '',
    })
  );
  const [log, setLog] = useState(() => (MOCK ? loadInitialLog(meds) : load(`log_${planId}`, {})));
  const [tab, setTab] = useState('home');
  const [openDose, setOpenDose] = useState(null);
  const [selectedDose, setSelectedDose] = useState(null);
  const [scanState, setScanState] = useState('');
  const [scanning, setScanning] = useState(false);
  const [invite, setInvite] = useState(null);
  const [slowMap, setSlowMap] = useState({});
  const [voiceState, setVoiceState] = useState(() => voiceController.getState());
  const [now, setNow] = useState(() => new Date());

  // Load the approved plan; fall back to the copy saved on the phone when offline.
  useEffect(() => {
    if (MOCK || !planId) return;
    let live = true;
    setPlanState('loading');
    backend
      .fetchPlan(planId)
      .then((p) => {
        if (!live) return;
        setPlan(p);
        setPlanState('ok');
      })
      .catch((e) => {
        if (!live) return;
        if (e.status === 404) {
          setPlan(null);
          setPlanState('missing');
          setScanState('fail');
        } else {
          const cached = backend.cachedPlan(planId);
          setPlan(cached);
          setPlanState(cached ? 'offline' : 'missing');
          if (!cached) setScanState('fail');
        }
      });
    setLog(load(`log_${planId}`, {}));
    return () => {
      live = false;
    };
  }, [planId]);

  // In live mode the "user" is the plan: no name, language chosen by the pharmacist.
  useEffect(() => {
    if (MOCK) return;
    setUser(plan && planId ? { id: planId, name: '', lang: plan.language || 'en' } : null);
  }, [plan, planId]);

  // Defaults to pharmacy-assigned language from QR record; patient can override in Settings
  const lang = cfg.lang || user?.lang || patient.lang || 'en';
  const t = translations[lang] || translations.en;

  useEffect(() => {
    save('cfg', cfg);
  }, [cfg]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (MOCK || planId) save(logKey, log);
  }, [log, logKey, planId]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => voiceController.subscribe(setVoiceState), []);

  // Voice: a medicine's instruction plays the pharmacist-approved ElevenLabs audio from the backend.
  // Short status phrases ("taken", "not yet") stay on the phone's own speech.
  useEffect(() => {
    if (MOCK || !planId) {
      setAudioResolver(null);
      return undefined;
    }
    const status = new Set([t.advice, t.later, t.alreadyTaken, t.taken]);
    setAudioResolver((text, speechLang, slow, activeId) => {
      if (status.has(text) || !activeId) return null;
      const m = String(activeId).match(/^(?:confirm\|)?m(\d+)\|/);
      if (!m || String(activeId).startsWith('confirm|')) return null;
      return voiceUrl(planId, Number(m[1]), speechLang, slow);
    });
    return () => setAudioResolver(null);
  }, [planId, t]);

  // ---- Sync taken taps to the backend (and pull taps made on another phone) -------------------
  const logRef = useRef(log);
  logRef.current = log;
  const syncing = useRef(false);
  const sync = useCallback(async () => {
    if (MOCK || !planId || !plan || syncing.current) return;
    syncing.current = true;
    try {
      const next = await syncLog(planId, logRef.current);
      setLog((cur) => {
        const merged = { ...cur };
        for (const [k, v] of Object.entries(next)) {
          // never overwrite a newer local tap that is still waiting to sync
          if (!(cur[k] && cur[k].synced === false && v.synced === false)) merged[k] = v;
        }
        return merged;
      });
    } catch {
      // Offline: taps stay on the phone (synced: false) and go up next time
    } finally {
      syncing.current = false;
    }
  }, [planId, plan]);

  useEffect(() => {
    if (MOCK || !plan) return;
    sync();
    const timer = setInterval(sync, SYNC_EVERY_MS);
    window.addEventListener('online', sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', sync);
    };
  }, [plan, sync]);

  // Caregiver invite (needs the network once; then kept on the phone)
  useEffect(() => {
    if (MOCK || !planId || tab !== 'care' || invite) return;
    backend
      .caregiverInvite(planId)
      .then((code) =>
        setInvite({ code, url: CAREGIVER_APP_URL ? `${CAREGIVER_APP_URL}?invite=${code}` : code })
      )
      .catch(() => {});
  }, [tab, planId, invite]);

  const dayKey = getDayKey(0);
  const today = buildTodaySchedule(meds);
  const sosSlot = currentSlot(now);
  const sos = meds.filter((m) => m.asNeeded).map((med) => ({ med, slot: sosSlot }));

  const getStatus = useCallback(
    (med, slot) => getDoseStatus(log, med, slot, now),
    [log, now]
  );

  const checkLocked = useCallback(
    (slot) => isDoseLocked(slot, cfg.demo, now),
    [cfg.demo, now]
  );

  const doneCount = today.filter(({ med, slot }) => getStatus(med, slot) === 'taken').length;
  const nextDose =
    today.find(({ med, slot }) => ['due', 'pending'].includes(getStatus(med, slot))) || null;

  // Foreground reminder while the app is open
  useEffect(() => {
    if (!user) return;
    const dueItem = today.find(({ med, slot }) => getStatus(med, slot) === 'due');
    if (!dueItem) return;
    const doseKey = makeDoseKey(dayKey, dueItem.med.id, dueItem.slot);
    if (load('said', '') === doseKey) return;
    save('said', doseKey);

    if (cfg.auto) {
      const speech = buildDoseSpeech(dueItem.med, dueItem.slot, 'due', lang);
      voiceController.play(speech, lang, cfg.slow, `${dueItem.med.id}|${dueItem.slot}`);
    }
    if (
      cfg.notify &&
      typeof window !== 'undefined' &&
      window.Notification?.permission === 'granted'
    ) {
      try {
        new window.Notification('Dawai Dost', {
          body: `${getMedSpeechLabel(dueItem.med, lang)} — ${t[dueItem.slot]}`,
        });
      } catch {
        // Ignore notification errors
      }
    }
  }, [user, today, getStatus, dayKey, cfg.auto, cfg.notify, cfg.slow, lang, t]);

  const updateCfg = (key, value) => {
    if (key === 'lang') {
      voiceController.stop();
    }
    setCfg((prev) => ({ ...prev, [key]: value }));
  };

  const handleScanned = useCallback((text) => {
    setScanning(false);
    const id = planIdFrom(text);
    if (!id) {
      setScanState('fail');
      return;
    }
    save('plan_id', id);
    setScanState('');
    setPlanId(id);
  }, []);

  const handleScanCancel = useCallback((noCamera) => {
    setScanning(false);
    if (noCamera) setScanState('fail');
  }, []);

  const handleVerify = async () => {
    if (!MOCK) {
      setScanState('');
      setScanning(true);
      return;
    }
    setScanState('busy');
    try {
      const verified = await api.verifyPatient(api.mockScan());
      const patientRecord = { ...verified, lang: verified.lang || patient.lang || 'en' };
      save('user', patientRecord);
      setUser(patientRecord);
      setScanState('');
    } catch {
      setScanState('fail');
    }
  };

  const handleResetVerify = () => {
    voiceController.stop();
    clearKey('user');
    clearKey('plan_id');
    setUser(null);
    setPlanId(null);
    setPlan(null);
    setInvite(null);
    setPlanState('none');
    setOpenDose(null);
    setTab('home');
    setScanState('');
  };

  const handlePlay = (text, speechLang, slow, activeId) => {
    voiceController.play(text, speechLang, slow, activeId);
  };

  const handlePause = (activeId) => {
    voiceController.pause(activeId);
  };

  const handleReplay = (text, speechLang, slow, activeId) => {
    voiceController.replay(text, speechLang, slow, activeId);
  };

  const handleToggleSlow = (baseKey, speechText, wasPlaying) => {
    const nextSlow = !(slowMap[baseKey] ?? cfg.slow);
    setSlowMap((prev) => ({ ...prev, [baseKey]: nextSlow }));
    if (wasPlaying && speechText) {
      const activeId = voiceState.activeId || baseKey;
      voiceController.replay(speechText, lang, nextSlow, activeId);
    }
  };

  const handleOpenDose = (dose) => {
    setSelectedDose(dose);
    setOpenDose(dose);
    if (cfg.auto) {
      const st = getStatus(dose.med, dose.slot);
      const speech = buildDoseSpeech(dose.med, dose.slot, st, lang);
      voiceController.play(
        speech,
        lang,
        slowMap[`${dose.med.id}|${dose.slot}`] ?? cfg.slow,
        `${dose.med.id}|${dose.slot}|sheet`
      );
    }
  };

  const handleTake = (med, slot) => {
    if (!user) return;
    const currentStatus = getStatus(med, slot);
    if (currentStatus === 'missed') {
      voiceController.play(t.advice, lang, cfg.slow, `${med.id}|${slot}`);
      return;
    }
    if (!med.asNeeded && checkLocked(slot)) {
      voiceController.play(t.later, lang, cfg.slow, `${med.id}|${slot}`);
      return;
    }

    const result = recordDose(log, {
      dayKey,
      patientId: user.id,
      medId: med.id,
      slot,
    });

    if (result.duplicate) {
      voiceController.play(t.alreadyTaken, lang, cfg.slow, `${med.id}|${slot}`);
      return;
    }

    if (result.recorded) {
      setLog(result.updatedLog);
      logRef.current = result.updatedLog;
      voiceController.play(t.taken, lang, cfg.slow, `confirm|${med.id}|${slot}`);
      setTimeout(sync, 0);
    }
  };

  if (!user) {
    return (
      <>
        <WelcomeScreen
          scanState={planState === 'loading' ? 'busy' : scanState}
          onVerify={handleVerify}
          t={t}
        />
        {scanning && <QrScanner onResult={handleScanned} onCancel={handleScanCancel} t={t} />}
      </>
    );
  }

  const openStatus = openDose ? getStatus(openDose.med, openDose.slot) : null;
  const openRecord = openDose
    ? log[makeDoseKey(dayKey, openDose.med.id, openDose.slot)]
    : null;
  const openLocked = openDose && !openDose.med.asNeeded ? checkLocked(openDose.slot) : false;
  const openVoiceBase = openDose ? `${openDose.med.id}|${openDose.slot}` : '';
  const openSlow = openDose ? (slowMap[openVoiceBase] ?? cfg.slow) : cfg.slow;

  return (
    <div className="dd-app">
      <div className="dd-ambient-glow" aria-hidden="true" />
      <main className="dd-shell">
        {tab === 'home' && (
          <PatientHome
            user={user}
            today={today}
            sos={sos}
            sosSlot={sosSlot}
            doneCount={doneCount}
            nextDose={nextDose}
            selectedDose={selectedDose}
            log={log}
            dayKey={dayKey}
            getStatus={getStatus}
            isLocked={checkLocked}
            lang={lang}
            t={t}
            slowMap={slowMap}
            defaultSlow={cfg.slow}
            onToggleSlow={handleToggleSlow}
            voiceState={voiceState}
            onPlay={handlePlay}
            onPause={handlePause}
            onReplay={handleReplay}
            onOpen={handleOpenDose}
            onTake={handleTake}
          />
        )}

        {tab === 'history' && (
          <HistoryView
            meds={meds}
            today={today}
            log={log}
            getStatus={getStatus}
            t={t}
          />
        )}

        {tab === 'care' && (
          <CaregiverView
            caregiver={caregiver}
            phone={cfg.phone}
            invite={MOCK ? null : invite}
            onGoSettings={() => setTab('settings')}
            t={t}
          />
        )}

        {tab === 'settings' && (
          <SettingsView
            user={user}
            cfg={cfg}
            lang={lang}
            onUpdateCfg={updateCfg}
            onResetVerify={handleResetVerify}
            t={t}
          />
        )}
      </main>

      <DoseSheet
        dose={openDose}
        status={openStatus}
        record={openRecord}
        locked={openLocked}
        lang={lang}
        t={t}
        slow={openSlow}
        onToggleSlow={handleToggleSlow}
        voiceState={voiceState}
        onPlay={handlePlay}
        onPause={handlePause}
        onReplay={handleReplay}
        onTake={handleTake}
        onClose={() => {
          voiceController.stop();
          setOpenDose(null);
        }}
        onGoCare={() => setTab('care')}
      />

      <BottomNav
        tab={tab}
        onSelect={(nextTab) => {
          setTab(nextTab);
          setOpenDose(null);
        }}
        t={t}
      />
    </div>
  );
}
