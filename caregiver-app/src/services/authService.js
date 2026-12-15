import { MOCK_CAREGIVER } from '../data/mockData';
import { clearLocal, delay, loadLocal, saveLocal } from './client';
import { IS_MOCK } from './live';

/**
 * Caregiver Authentication Service (Mock until backend auth endpoint is ready).
 * Expected backend endpoints:
 * - POST /api/caregiver/auth/login
 * - POST /api/caregiver/auth/logout
 * - GET  /api/caregiver/me
 * - PATCH /api/caregiver/me
 */
export const authService = {
  getSession() {
    const s = loadLocal('session', null);
    if (s || IS_MOCK) return s;
    // Live mode: the backend has no caregiver accounts yet; the patient's invite code is the access.
    const session = {
      sessionId: `local_${Date.now()}`,
      caregiver: loadLocal('profile', null) || { ...MOCK_CAREGIVER, name: 'Caregiver', phone: '', email: '' },
      isMockSession: false,
      signedInAt: new Date().toISOString(),
    };
    saveLocal('session', session);
    return session;
  },

  async login({ identifier, passcode }) {
    await delay(450);
    const trimmedId = (identifier || '').trim();
    const trimmedPass = (passcode || '').trim();

    if (!trimmedId || !trimmedPass) {
      throw new Error('Please enter both your caregiver contact/ID and demo passkey.');
    }

    if (trimmedPass.toUpperCase() === 'FAIL' || trimmedPass.length < 4) {
      throw new Error('Verification could not complete. Use demo passkey CARE2026 (at least 4 characters).');
    }

    const storedProfile = loadLocal('profile', null);
    const caregiver = storedProfile || { ...MOCK_CAREGIVER };
    const session = {
      sessionId: `mock_sess_${Date.now()}`,
      caregiver,
      isMockSession: true,
      signedInAt: new Date().toISOString(),
    };
    saveLocal('session', session);
    saveLocal('profile', caregiver);
    return session;
  },

  async updateProfile(updates) {
    await delay(250);
    const session = loadLocal('session', null);
    const current = loadLocal('profile', { ...MOCK_CAREGIVER });
    const updated = { ...current, ...updates };
    saveLocal('profile', updated);
    if (session) {
      const nextSession = { ...session, caregiver: updated };
      saveLocal('session', nextSession);
    }
    return updated;
  },

  async logout() {
    await delay(150);
    clearLocal('session');
  },
};
