// Live Dawai Dost backend for the standalone patient app.
//
// The patient app only ever knows a plan id (from the QR sticker the pharmacist printed after approval).
// It reads the zero-text plan (GET /api/plans/<id>) and syncs taken taps (POST /api/plans/<id>/doses).
// Medicine names never reach this app.
//
// Base URL: VITE_API_BASE (see .env.example). Unset during `npm run dev` -> same host, port 5000.
// Unset in a production build -> same origin as the page.

import { load, save } from './storage';

const env = import.meta.env || {};

export const API_BASE =
  env.VITE_API_BASE ??
  (env.DEV && typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:5000`
    : '');

// Backend slot names <-> this app's slot names.
export const TO_SERVER_SLOT = { morning: 'morning', noon: 'afternoon', evening: 'evening', night: 'night' };
export const FROM_SERVER_SLOT = { morning: 'morning', afternoon: 'noon', evening: 'evening', night: 'night' };

const PLAN_ID = /^[A-Za-z0-9]{1,32}$/;

async function call(path, init) {
  const res = await fetch(API_BASE + path, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.error || `server error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return body;
}

/** ElevenLabs audio for the n-th medicine of the plan (made by the backend from the approved plan). */
export function voiceUrl(planId, n, lang, slow) {
  return `${API_BASE}/api/plans/${encodeURIComponent(planId)}/voice/${n}?lang=${lang}${slow ? '&slow=1' : ''}`;
}

/** A plan id from a scanned QR text or this page's URL: ...#/p/<id>, .../p/<id>, ?plan=<id>, or the bare id. */
export function planIdFrom(text) {
  if (!text) return null;
  const s = String(text).trim();
  const m = s.match(/[#/]p\/([A-Za-z0-9]{1,32})(?:$|[/?#&])/) || s.match(/[?&]plan=([A-Za-z0-9]{1,32})/);
  if (m) return m[1];
  return PLAN_ID.test(s) ? s : null;
}

export function planIdFromLocation() {
  if (typeof window === 'undefined') return null;
  return planIdFrom(window.location.href);
}

export const backend = {
  async fetchPlan(planId) {
    const plan = await call(`/api/plans/${encodeURIComponent(planId)}`);
    save(`plan_${planId}`, plan); // offline copy
    return plan;
  },

  cachedPlan(planId) {
    return load(`plan_${planId}`, null);
  },

  fetchDoses(planId) {
    return call(`/api/plans/${encodeURIComponent(planId)}/doses`);
  },

  postDoses(planId, doses) {
    return call(`/api/plans/${encodeURIComponent(planId)}/doses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ doses }),
    });
  },

  async caregiverInvite(planId) {
    const cached = load(`invite_${planId}`, null);
    if (cached) return cached;
    const { invite_code } = await call(`/api/plans/${encodeURIComponent(planId)}/caregiver-invite`, { method: 'POST' });
    save(`invite_${planId}`, invite_code);
    return invite_code;
  },
};

const FOOD = { before_food: 'before', after_food: 'after', with_food: 'with', any: 'any' };

function daysSince(iso, now = new Date()) {
  const start = new Date(iso);
  if (Number.isNaN(start.getTime())) return 0;
  const a = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.floor((b - a) / 86400000));
}

/** Tablets: the number itself. Liquids: one spoon per 5 ml, in halves. */
function unitsFor(amount, doseUnit) {
  if (!amount) return 0;
  if (doseUnit === 'ml') return Math.max(0.5, Math.round((amount / 5) * 2) / 2);
  return amount;
}

/** The server's zero-text plan -> the medicine objects the screens use. */
export function planToMeds(plan, now = new Date()) {
  const elapsed = daysSince(plan.start, now);
  return plan.medicines.map((m, index) => {
    const dose = {};
    const times = [];
    for (const [serverSlot, appSlot] of Object.entries(FROM_SERVER_SLOT)) {
      const q = m.dosage?.[serverSlot] || 0;
      if (q > 0) {
        dose[appSlot] = q;
        times.push(appSlot);
      }
    }
    const firstQty = times.length ? dose[times[0]] : 1;
    return {
      id: `m${index}`,
      index,
      look: m.look,
      form: m.form,
      unit: m.dose_unit,
      dose, // amount per slot, in dose_unit
      qty: unitsFor(firstQty, m.dose_unit),
      food: FOOD[m.food_relation] || 'any',
      times: m.as_needed ? [] : times,
      asNeeded: Boolean(m.as_needed),
      maxPerDay: m.max_per_day,
      day: Math.min(m.duration_days || 1, elapsed + 1),
      days: m.duration_days || 1,
      audioKey: m.audio_key,
      live: true,
    };
  });
}

/** Units (dots) to show for a medicine at a slot. */
export function qtyOf(med, slot) {
  if (med.dose && slot && med.dose[slot]) return unitsFor(med.dose[slot], med.unit);
  return med.qty || 1;
}

/** Push every unsynced tap; merge the server's list back in. Returns the new log (or the old one on failure). */
export async function syncLog(planId, log) {
  const pending = Object.entries(log).filter(([, r]) => r && r.synced === false);
  let serverDoses;
  const next = { ...log };
  if (pending.length) {
    const doses = pending.map(([key, r]) => {
      const [day, medId, slot] = key.split('|');
      return { day, med: Number(medId.slice(1)), slot: TO_SERVER_SLOT[slot] || slot, taken_at: r.takenAt };
    });
    const res = await backend.postDoses(planId, doses);
    serverDoses = res.doses;
    // The server refused these (e.g. outside the course): keep them on the phone, stop retrying.
    for (const { index } of res.rejected || []) {
      const [key, r] = pending[index];
      next[key] = { ...r, synced: 'rejected' };
    }
  } else {
    serverDoses = (await backend.fetchDoses(planId)).doses;
  }
  for (const d of serverDoses) {
    const key = `${d.day}|m${d.med}|${FROM_SERVER_SLOT[d.slot] || d.slot}`;
    next[key] = { ...(next[key] || {}), medicationId: `m${d.med}`, slot: FROM_SERVER_SLOT[d.slot], takenAt: d.taken_at, synced: true };
  }
  return next;
}
