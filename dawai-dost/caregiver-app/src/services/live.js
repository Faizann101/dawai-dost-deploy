// Live Dawai Dost backend for the standalone caregiver app.
//
// The caregiver pairs with an invite code that the patient's phone shows (Caregiver tab: QR + share).
// GET /api/caregiver/<code> returns the pharmacist-approved plan (with medicine names) and the
// patient's taken taps. The caregiver app only reads: it cannot change the plan or mark doses.

import { TIMING_WINDOWS } from '../data/mockData';
import { loadLocal, saveLocal } from './client';
import { setVisual } from './visual';

const env = import.meta.env || {};

export const IS_MOCK =
  env.VITE_MOCK === '1' ||
  (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mock') === '1');

export const LIVE_API_BASE =
  env.VITE_API_BASE_URL ??
  (env.DEV && typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:5000`
    : '');

const FROM_SERVER_SLOT = { morning: 'morning', afternoon: 'noon', evening: 'evening', night: 'night' };
const SLOT_ORDER = ['morning', 'noon', 'evening', 'night'];
const FOOD = {
  before_food: ['before', 'Before food'],
  after_food: ['after', 'After food'],
  with_food: ['with', 'With food'],
  any: ['any', 'Any time'],
};

export async function fetchCaregiverView(code) {
  const clean = String(code || '').trim().toUpperCase();
  let res;
  try {
    res = await fetch(`${LIVE_API_BASE}/api/caregiver/${encodeURIComponent(clean)}`);
  } catch {
    const cached = loadLocal(`view_${clean}`, null);
    if (cached) {
      setVisual(cached.visual);
      return { ...cached, offline: true };
    }
    throw new Error(`Cannot reach the Dawai Dost server${LIVE_API_BASE ? ` at ${LIVE_API_BASE}` : ''}.`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(res.status === 404 ? 'Invite code not recognised. Ask for the code shown in the patient app.' : body.error || `Server error ${res.status}`);
  }
  saveLocal(`view_${clean}`, body);
  setVisual(body.visual); // draw exactly the icons stored in the approved plan
  return body;
}

function localDay(d) {
  return d.toLocaleDateString('en-CA');
}

function startOfLocalDay(iso) {
  const d = new Date(iso);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function amountLabel(q, unit) {
  if (unit === 'ml') return `${q} ml`;
  const u = unit || 'tablet';
  return `${q} ${u}${q === 1 ? '' : 's'}`;
}

/** Plan -> the medication objects the screens use. */
export function toMedications(view, now = new Date()) {
  const dayIdx = Math.floor((startOfLocalDay(now.toISOString()) - startOfLocalDay(view.start)) / 86400000);
  return view.medicines.map((m) => {
    const times = m.as_needed
      ? []
      : Object.entries(m.dosage || {})
          .filter(([, q]) => q > 0)
          .map(([s]) => FROM_SERVER_SLOT[s])
          .sort((a, b) => SLOT_ORDER.indexOf(a) - SLOT_ORDER.indexOf(b));
    const first = Object.values(m.dosage || {}).find((q) => q > 0) || 1;
    const [food, foodLabel] = FOOD[m.food_relation] || FOOD.any;
    const freq = ['morning', 'afternoon', 'evening', 'night'].map((s) => m.dosage?.[s] || 0).join('-');
    return {
      id: `m${m.index}`,
      name: m.name,
      strength: '',
      look: m.look,
      doseQty: first,
      doseLabel: m.as_needed
        ? `Only when needed${m.max_per_day ? `, max ${m.max_per_day}/day` : ''}`
        : amountLabel(first, m.dose_unit),
      frequency: m.as_needed ? 'SOS' : freq,
      foodInstruction: food,
      foodLabel,
      times,
      asNeeded: m.as_needed,
      currentDay: Math.min(m.duration_days || 1, Math.max(1, dayIdx + 1)),
      durationDays: m.duration_days || 1,
      approvedBy: 'Pharmacist approved',
    };
  });
}

/** Scheduled doses from the plan + the patient's taps -> dose events (taken / unconfirmed / pending / missed). */
export function toDoseEvents(view, medications, now = new Date()) {
  const taken = new Map();
  for (const d of view.doses || []) taken.set(`${d.day}|m${d.med}|${FROM_SERVER_SLOT[d.slot]}`, d);

  const start = startOfLocalDay(view.start);
  const today = startOfLocalDay(now.toISOString());
  const hr = now.getHours() + now.getMinutes() / 60;
  const events = [];
  const seen = new Set();

  for (const med of medications) {
    for (let n = 0; n < med.durationDays; n++) {
      const day = new Date(start);
      day.setDate(start.getDate() + n);
      if (day > today) break;
      const dayKey = localDay(day);
      for (const slot of med.times) {
        const win = TIMING_WINDOWS[slot];
        const scheduled = new Date(day);
        scheduled.setHours(win.dueHour, 0, 0, 0);
        const key = `${dayKey}|${med.id}|${slot}`;
        const tap = taken.get(key);
        let status;
        if (tap) status = 'taken';
        else if (day < today || hr >= win.endHour) status = 'missed';
        else if (hr >= win.dueHour) status = 'unconfirmed';
        else status = 'pending';
        seen.add(key);
        events.push({
          id: `evt_${key}`,
          patientId: view.invite_code,
          medicationId: med.id,
          medicationName: med.name,
          strength: '',
          slot,
          dayKey,
          scheduledAt: scheduled.toISOString(),
          takenAt: tap ? tap.taken_at : null,
          status,
          note: tap ? 'Confirmed in patient app' : status === 'missed' ? 'Window closed without a tap' : status === 'unconfirmed' ? 'Due now, no tap yet' : `Scheduled for ${win.scheduledTime}`,
          synced: true,
        });
      }
    }
  }
  // "Only when needed" taps (no schedule) still show up as taken.
  for (const [key, tap] of taken) {
    if (seen.has(key)) continue;
    const med = medications.find((m) => m.id === `m${tap.med}`);
    if (!med) continue;
    events.push({
      id: `evt_${key}`,
      patientId: view.invite_code,
      medicationId: med.id,
      medicationName: med.name,
      strength: '',
      slot: FROM_SERVER_SLOT[tap.slot],
      dayKey: tap.day,
      scheduledAt: tap.taken_at,
      takenAt: tap.taken_at,
      status: 'taken',
      note: 'Taken when needed',
      synced: true,
    });
  }
  return events;
}

/** Alerts derived from the events: missed doses and recent taps. Read state is kept on this phone. */
export function toNotifications(events) {
  const read = loadLocal('live_read', {});
  const list = [];
  for (const e of events) {
    if (e.status === 'missed') {
      const win = TIMING_WINDOWS[e.slot];
      list.push({
        id: `missed_${e.id}`,
        patientId: e.patientId,
        type: 'missed_dose',
        severity: 'warning',
        title: `Missed ${win.label} dose · ${e.medicationName}`,
        message: `No tap in the ${win.label.toLowerCase()} window on ${e.dayKey}. Check in before advising; do not double the next dose.`,
        medicationId: e.medicationId,
        slot: e.slot,
        createdAt: new Date(new Date(e.scheduledAt).getTime() + (win.endHour - win.dueHour) * 3600000).toISOString(),
      });
    } else if (e.status === 'taken') {
      list.push({
        id: `taken_${e.id}`,
        patientId: e.patientId,
        type: 'patient_activity',
        severity: 'success',
        title: `Taken · ${e.medicationName}`,
        message: `Confirmed in the patient app (${TIMING_WINDOWS[e.slot]?.label || e.slot}).`,
        medicationId: e.medicationId,
        slot: e.slot,
        createdAt: e.takenAt,
      });
    }
  }
  return list
    .map((n) => ({ ...n, read: Boolean(read[n.id]), synced: true }))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 50);
}

export function markRead(ids, value = true) {
  const read = loadLocal('live_read', {});
  for (const id of ids) read[id] = value;
  saveLocal('live_read', read);
}

// One fetch per refresh: the five services share it for a few seconds.
let memo = { code: null, at: 0, promise: null };
export function getView(code) {
  const now = Date.now();
  if (memo.code === code && now - memo.at < 4000 && memo.promise) return memo.promise;
  memo = { code, at: now, promise: fetchCaregiverView(code).catch((e) => { memo.promise = null; throw e; }) };
  return memo.promise;
}

export async function liveEvents(code) {
  const view = await getView(code);
  const meds = toMedications(view);
  return { view, meds, events: toDoseEvents(view, meds) };
}
