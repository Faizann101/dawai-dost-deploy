import {
  MOCK_PATIENT,
  MOCK_PRESCRIPTION,
  TIMING_WINDOWS,
  buildInitialMockDoseHistory,
} from '../data/mockData';
import { delay, loadLocal, saveLocal } from './client';
import { IS_MOCK, liveEvents } from './live';

function getOrSeedHistory() {
  const cached = loadLocal('dose_history', null);
  const todayKey = new Date().toLocaleDateString('en-CA');
  if (Array.isArray(cached) && cached.some((e) => e.dayKey === todayKey)) {
    return cached;
  }
  const seeded = buildInitialMockDoseHistory();
  saveLocal('dose_history', seeded);
  return seeded;
}

/**
 * Dose History & Adherence Summary Service (Mock).
 * Expected backend endpoints:
 * - GET /api/caregiver/patients/:patientId/doses?days=7&medicationId=...
 * - GET /api/caregiver/patients/:patientId/adherence
 */
export const adherenceService = {
  async getDoseHistory(patientId, { medicationId = 'all', status = 'all' } = {}) {
    if (!patientId) return [];
    let all;
    if (IS_MOCK) {
      await delay(220);
      if (patientId !== MOCK_PATIENT.id) return [];
      all = getOrSeedHistory();
    } else {
      all = (await liveEvents(patientId)).events;
    }
    return all
      .filter((evt) => (medicationId === 'all' ? true : evt.medicationId === medicationId))
      .filter((evt) => (status === 'all' ? true : evt.status === status))
      .sort((a, b) => new Date(b.scheduledAt) - new Date(a.scheduledAt));
  },

  async getAdherenceSummary(patientId) {
    if (!patientId) return null;
    let all;
    let prescription = MOCK_PRESCRIPTION;
    if (IS_MOCK) {
      await delay(220);
      if (patientId !== MOCK_PATIENT.id) return null;
      all = getOrSeedHistory();
    } else {
      const live = await liveEvents(patientId);
      all = live.events;
      prescription = live.meds;
    }
    const todayKey = new Date().toLocaleDateString('en-CA');
    const todayEvents = all.filter((e) => e.dayKey === todayKey);

    const counts = {
      taken: todayEvents.filter((e) => e.status === 'taken').length,
      pending: todayEvents.filter((e) => e.status === 'pending').length,
      unconfirmed: todayEvents.filter((e) => e.status === 'unconfirmed').length,
      missed: todayEvents.filter((e) => e.status === 'missed').length,
      total: todayEvents.length,
    };

    const nextEvent =
      todayEvents
        .filter((e) => e.status === 'unconfirmed' || e.status === 'pending')
        .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))[0] || null;

    const nextDose = nextEvent
      ? {
          ...nextEvent,
          medication: prescription.find((m) => m.id === nextEvent.medicationId) || null,
          timing: TIMING_WINDOWS[nextEvent.slot] || null,
        }
      : null;

    // Build 7-day chart summary
    const weekly = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const dayKey = d.toLocaleDateString('en-CA');
      const dayEvents = all.filter((e) => e.dayKey === dayKey);
      const taken = dayEvents.filter((e) => e.status === 'taken').length;
      const missed = dayEvents.filter((e) => e.status === 'missed').length;
      const total = dayEvents.length || 1;
      weekly.push({
        dayKey,
        dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dateNum: dayKey.slice(8),
        taken,
        missed,
        total: dayEvents.length,
        percentage: Math.round((taken / total) * 100),
      });
    }

    return {
      todayKey,
      counts,
      adherenceRate: counts.total > 0 ? Math.round((counts.taken / counts.total) * 100) : 0,
      nextDose,
      weekly,
      synced: !IS_MOCK,
    };
  },
};
