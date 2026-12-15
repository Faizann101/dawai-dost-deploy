import { MOCK_PATIENT, MOCK_PERMISSIONS } from '../data/mockData';
import { clearLocal, delay, loadLocal, saveLocal } from './client';
import { IS_MOCK, fetchCaregiverView } from './live';

const DISCONNECTED = {
  status: 'disconnected',
  patientId: null,
  patientName: null,
  inviteCode: '',
  connectedAt: null,
  permissions: { ...MOCK_PERMISSIONS },
  synced: false,
};

/**
 * Patient-Caregiver Connection & Pairing Service (Mock).
 * Expected backend endpoints:
 * - GET  /api/caregiver/connections
 * - POST /api/caregiver/connections/pair
 * - DELETE /api/caregiver/connections/:patientId
 */
export const connectionService = {
  async getConnectionStatus() {
    if (!IS_MOCK) {
      // ?invite=DD-XXXXXX in the link the patient shared: pair straight away
      const fromUrl = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('invite') : null;
      const saved = loadLocal('live_connection', null);
      if (fromUrl && (!saved || saved.inviteCode !== fromUrl.toUpperCase())) {
        try {
          return await this.requestPairing(fromUrl);
        } catch {
          // fall through to the saved state / connect screen
        }
      }
      return saved || { ...DISCONNECTED };
    }
    await delay(180);
    return loadLocal('connection', {
      status: 'connected', // 'connected' | 'pending' | 'disconnected'
      patientId: MOCK_PATIENT.id,
      patientName: MOCK_PATIENT.name,
      inviteCode: MOCK_PATIENT.inviteCode,
      connectedAt: MOCK_PATIENT.connectedAt,
      permissions: { ...MOCK_PERMISSIONS },
      synced: false,
    });
  },

  async requestPairing(inviteCode, { patientName = '', patientPhone = '' } = {}) {
    const code = (inviteCode || '').trim().toUpperCase();
    if (!IS_MOCK) {
      if (!code) throw new Error('Enter the invite code from the patient app (DD- and six letters/numbers).');
      const view = await fetchCaregiverView(code); // throws if the code is wrong
      const next = {
        status: 'connected',
        patientId: code,
        patientName: patientName.trim() || 'Patient',
        patientPhone: patientPhone.trim(),
        inviteCode: code,
        planId: view.plan_id,
        connectedAt: new Date().toISOString(),
        permissions: { ...MOCK_PERMISSIONS },
        synced: true,
      };
      saveLocal('live_connection', next);
      return next;
    }
    await delay(500);
    if (!code) {
      throw new Error('Enter a patient invite code (e.g. DD-MEENA-01) to send a connection request.');
    }
    if (code === 'INVALID' || code.length < 5) {
      throw new Error('Invite code was not recognised. Try DD-MEENA-01 for the demo patient.');
    }

    const next = {
      status: code === 'PENDING-TEST' ? 'pending' : 'connected',
      patientId: MOCK_PATIENT.id,
      patientName: MOCK_PATIENT.name,
      inviteCode: code,
      connectedAt: new Date().toISOString(),
      permissions: { ...MOCK_PERMISSIONS },
      synced: false,
    };
    saveLocal('connection', next);
    return next;
  },

  async disconnectPatient() {
    if (!IS_MOCK) {
      clearLocal('live_connection');
      return { ...DISCONNECTED };
    }
    await delay(250);
    const next = {
      status: 'disconnected',
      patientId: null,
      patientName: null,
      inviteCode: '',
      connectedAt: null,
      permissions: { ...MOCK_PERMISSIONS },
      synced: false,
    };
    saveLocal('connection', next);
    return next;
  },
};
