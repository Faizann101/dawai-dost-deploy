import { buildInitialMockNotifications } from '../data/mockData';
import { delay, loadLocal, saveLocal } from './client';
import { IS_MOCK, liveEvents, markRead, toNotifications } from './live';

const DEFAULT_PREFS = {
  missedDoseAlerts: true,
  upcomingDoseReminders: true,
  patientActivityUpdates: true,
  dailySummary: true,
  quietHours: false,
};

function getOrSeedNotifications() {
  const cached = loadLocal('notifications', null);
  if (Array.isArray(cached) && cached.length > 0) return cached;
  const seeded = buildInitialMockNotifications();
  saveLocal('notifications', seeded);
  return seeded;
}

/**
 * Notifications & Read-Status Service (Mock).
 * Expected backend endpoints:
 * - GET   /api/caregiver/notifications
 * - PATCH /api/caregiver/notifications/:id/read
 * - POST  /api/caregiver/notifications/mark-all-read
 * - GET/PATCH /api/caregiver/notification-preferences
 */
export const notificationService = {
  async getNotifications(patientId) {
    if (!patientId) return [];
    if (!IS_MOCK) return toNotifications((await liveEvents(patientId)).events);
    await delay(200);
    const list = getOrSeedNotifications();
    return list
      .filter((n) => n.patientId === patientId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  async setReadStatus(notificationId, read = true) {
    if (!IS_MOCK) {
      markRead([notificationId], Boolean(read));
      const conn = loadLocal('live_connection', {});
      return conn.patientId ? toNotifications((await liveEvents(conn.patientId)).events) : [];
    }
    await delay(140);
    const list = getOrSeedNotifications();
    const updated = list.map((item) =>
      item.id === notificationId ? { ...item, read: Boolean(read), synced: false } : item
    );
    saveLocal('notifications', updated);
    return updated;
  },

  async markAllRead(patientId) {
    if (!IS_MOCK) {
      const list = toNotifications((await liveEvents(patientId)).events);
      markRead(list.map((n) => n.id));
      return list.map((n) => ({ ...n, read: true }));
    }
    await delay(180);
    const list = getOrSeedNotifications();
    const updated = list.map((item) =>
      item.patientId === patientId ? { ...item, read: true, synced: false } : item
    );
    saveLocal('notifications', updated);
    return updated;
  },

  getPreferences() {
    return loadLocal('notif_prefs', { ...DEFAULT_PREFS });
  },

  async updatePreferences(prefs) {
    await delay(160);
    const merged = { ...DEFAULT_PREFS, ...prefs };
    saveLocal('notif_prefs', merged);
    return merged;
  },
};
