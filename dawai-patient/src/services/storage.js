const PREFIX = 'dd_';

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function clearKey(key) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // Ignore
  }
}

/**
 * Records a taken dose with duplicate-dose protection.
 * Returns { updatedLog, recorded: boolean, duplicate: boolean, record }.
 */
export function recordDose(log, { dayKey, patientId, medId, slot }) {
  const key = `${dayKey}|${medId}|${slot}`;
  if (log[key]) {
    return {
      updatedLog: log,
      recorded: false,
      duplicate: true,
      record: log[key],
    };
  }
  const record = {
    patientId,
    medicationId: medId,
    slot,
    takenAt: new Date().toISOString(),
    synced: false,
  };
  return {
    updatedLog: { ...log, [key]: record },
    recorded: true,
    duplicate: false,
    record,
  };
}

export function countUnsynced(log) {
  return Object.values(log || {}).filter((entry) => entry && entry.synced === false).length;
}
