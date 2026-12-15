// Integration points: swap these mocks with Supabase / secure backend APIs.
import { patient, meds, caregiver } from '../data/mock';

let scanAttempts = 0;

export const api = {
  verifyPatient(qrPayload) {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (qrPayload === patient.id) {
          resolve({ ...patient });
        } else {
          reject(new Error('invalid_qr'));
        }
      }, 750);
    });
  },
  mockScan() {
    const shouldFailFirst =
      scanAttempts++ === 0 &&
      typeof window !== 'undefined' &&
      window.location.search.includes('failscan');
    return shouldFailFirst ? 'invalid' : patient.id;
  },
  getPlan() {
    return meds;
  },
  getCaregiver() {
    return caregiver;
  },
};
