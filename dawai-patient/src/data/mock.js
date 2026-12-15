// MOCK DATA ONLY. Confirmed pharmacist values for patient demo.
export const patient = {
  id: 'PT-DEMO-001',
  name: 'Meena',
  lang: 'en', // Pharmacy-assigned language ('en' | 'hi')
};

export const caregiver = {
  name: 'Arun',
  phone: '',
};

// Four timings, matching the backend plan (morning, afternoon, evening, night). 'noon' = the backend's afternoon.
export const TIMING_ORDER = ['morning', 'noon', 'evening', 'night'];

export const slots = {
  morning: 8,
  noon: 13,
  evening: 18,
  night: 21,
};

export const slotWindows = {
  morning: { label: '08:00', openHour: 7, dueHour: 8, endHour: 12 },
  noon: { label: '13:00', openHour: 12, dueHour: 13, endHour: 17 },
  evening: { label: '18:00', openHour: 17, dueHour: 18, endHour: 20 },
  night: { label: '21:00', openHour: 20, dueHour: 21, endHour: 24 },
};

/** The slot whose window we are in now (used for "only when needed" taps). */
export function currentSlot(now = new Date()) {
  const hr = now.getHours() + now.getMinutes() / 60;
  if (hr < slotWindows.noon.openHour) return 'morning';
  if (hr < slotWindows.evening.openHour) return 'noon';
  if (hr < slotWindows.night.openHour) return 'evening';
  return 'night';
}

// Confirmed pharmacist prescription:
// Amoxicillin 500 mg | 1 tablet | 1-0-1 | After food  | 5 days
// Pantoprazole 40 mg | 1 tablet | 1-0-0 | Before food | 5 days
// Cetirizine 10 mg   | 1 tablet | 0-0-1 | After food  | 3 days
export const meds = [
  {
    id: 'amoxicillin',
    name: 'Amoxicillin',
    strength: '500 mg',
    label: 'Amoxicillin 500 mg',
    qty: 1,
    frequency: '1-0-1',
    food: 'after',
    times: ['morning', 'night'],
    day: 3,
    days: 5,
    accent: '#E99A5A',
  },
  {
    id: 'pantoprazole',
    name: 'Pantoprazole',
    strength: '40 mg',
    label: 'Pantoprazole 40 mg',
    qty: 1,
    frequency: '1-0-0',
    food: 'before',
    times: ['morning'],
    day: 3,
    days: 5,
    accent: '#70D2BB',
  },
  {
    id: 'cetirizine',
    name: 'Cetirizine',
    strength: '10 mg',
    label: 'Cetirizine 10 mg',
    qty: 1,
    frequency: '0-0-1',
    food: 'after',
    times: ['night'],
    day: 2,
    days: 3,
    accent: '#B6A6F5',
  },
];

// Mock adherence for the past 6 days (leaving a few doses unconfirmed/missed for realistic history)
export const history = () => {
  const records = {};
  for (let n = 1; n < 7; n++) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    const dayStr = d.toLocaleDateString('en-CA');
    meds.forEach((med, i) => {
      // Only populate days within the medicine's active course so far
      if (n >= med.day) {
        // Still allow earlier days in 7-day history for 5-day meds if needed, or keep consistent
      }
      med.times.forEach((slot, j) => {
        if ((n + i + j) % 4 !== 0) {
          records[`${dayStr}|${med.id}|${slot}`] = {
            patientId: patient.id,
            medicationId: med.id,
            slot,
            takenAt: `${dayStr}T${String(slots[slot]).padStart(2, '0')}:10:00.000Z`,
            mock: true,
          };
        }
      });
    });
  }
  return records;
};
