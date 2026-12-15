import { slots, slotWindows } from '../data/mock';

export function getDayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() - offsetDays);
  return d.toLocaleDateString('en-CA');
}

export function makeDoseKey(dayKey, medId, slot) {
  return `${dayKey}|${medId}|${slot}`;
}

export function getCurrentHourDecimal(now = new Date()) {
  return now.getHours() + now.getMinutes() / 60;
}

/**
 * Determine dose status cleanly without automatically marking every
 * unconfirmed dose as missed.
 * - taken: confirmed in log
 * - missed: only after the timing window has genuinely elapsed
 * - due: within the active timing window
 * - pending: upcoming / not yet in the active window
 */
export function getDoseStatus(log, med, slot, now = new Date()) {
  const dayKey = getDayKey(0);
  const record = log[makeDoseKey(dayKey, med.id, slot)];
  if (record) return 'taken';
  if (med.asNeeded) return 'due'; // "only when needed": can be taken any time, never "missed"

  const hr = getCurrentHourDecimal(now);
  const win = slotWindows[slot];
  if (!win) {
    return hr >= slots[slot] ? 'due' : 'pending';
  }
  if (hr >= win.endHour) return 'missed';
  if (hr >= win.dueHour) return 'due';
  return 'pending';
}

export function isDoseLocked(slot, demoMode, now = new Date()) {
  if (demoMode) return false;
  const hr = getCurrentHourDecimal(now);
  const openHour = slotWindows[slot]?.openHour ?? slots[slot] - 1;
  return hr < openHour;
}

export function buildTodaySchedule(meds) {
  return meds
    .flatMap((med) => med.times.map((slot) => ({ med, slot })))
    .sort((a, b) => slots[a.slot] - slots[b.slot]);
}

export function formatClockTime(isoString) {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return '';
  }
}
