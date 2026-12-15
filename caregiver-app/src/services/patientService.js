import { MOCK_PATIENT, MOCK_PERMISSIONS, MOCK_PRESCRIPTION } from '../data/mockData';
import { delay, loadLocal } from './client';
import { IS_MOCK, getView, toMedications } from './live';

const LANG = { en: 'English', hi: 'हिन्दी (Hindi)' };

/**
 * Patient Profile & Prescription Retrieval Service (Mock).
 * Expected backend endpoints:
 * - GET /api/caregiver/patients/:patientId
 * - GET /api/caregiver/patients/:patientId/prescription
 */
export const patientService = {
  async getPatientProfile(patientId) {
    if (!IS_MOCK) {
      if (!patientId) return null;
      const view = await getView(patientId);
      const conn = loadLocal('live_connection', {});
      const meds = toMedications(view);
      const day = Math.max(...meds.map((m) => m.currentDay), 1);
      const days = Math.max(...meds.map((m) => m.durationDays), 1);
      return {
        id: patientId,
        name: conn.patientName || 'Patient',
        relationship: 'Linked by invite',
        assignedLanguage: view.language,
        languageLabel: LANG[view.language] || view.language,
        phone: conn.patientPhone || '',
        treatmentWindow: `Day ${Math.min(day, days)} of ${days}`,
        pharmacyName: 'Pharmacist-approved plan',
        connectedAt: conn.connectedAt,
        synced: !view.offline,
      };
    }
    await delay(200);
    if (!patientId || patientId !== MOCK_PATIENT.id) {
      return null;
    }
    // Exposes only authorized caregiver-safe info (no excessive medical records)
    return {
      id: MOCK_PATIENT.id,
      name: MOCK_PATIENT.name,
      relationship: MOCK_PATIENT.relationship,
      assignedLanguage: MOCK_PATIENT.assignedLanguage,
      languageLabel: MOCK_PATIENT.languageLabel,
      phone: MOCK_PATIENT.phone,
      treatmentWindow: MOCK_PATIENT.treatmentWindow,
      pharmacyName: MOCK_PATIENT.pharmacyName,
      connectedAt: MOCK_PATIENT.connectedAt,
      synced: false,
    };
  },

  async getPrescription(patientId) {
    if (!IS_MOCK) {
      if (!patientId) return { medications: [], permissions: { ...MOCK_PERMISSIONS } };
      const view = await getView(patientId);
      return { medications: toMedications(view), permissions: { ...MOCK_PERMISSIONS }, synced: !view.offline };
    }
    await delay(200);
    if (!patientId || patientId !== MOCK_PATIENT.id) {
      return { medications: [], permissions: { ...MOCK_PERMISSIONS } };
    }
    return {
      medications: MOCK_PRESCRIPTION.map((m) => ({ ...m })),
      permissions: { ...MOCK_PERMISSIONS },
      synced: false,
    };
  },
};
