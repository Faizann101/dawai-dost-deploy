/**
 * MOCK DATA ONLY — For development & UI preview before backend integration.
 * Shares exact prescription, patient IDs, and three timing categories with the patient app.
 */

export const MOCK_CAREGIVER = {
  id: 'CG-DEMO-001',
  name: 'Arun',
  relationship: 'Son · Primary Caregiver',
  phone: '+91 98765 43210',
  email: 'arun.caregiver@example.invalid',
  demoCode: 'CARE2026',
};

export const MOCK_PATIENT = {
  id: 'PT-DEMO-001',
  name: 'Meena',
  assignedLanguage: 'en', // 'en' | 'hi'
  languageLabel: 'English',
  relationship: 'Mother',
  phone: '+91 98765 01234',
  inviteCode: 'DD-MEENA-01',
  pharmacyName: 'Dawai Dost Demo Pharmacy',
  treatmentWindow: 'Day 3 of 5 active course',
  connectedAt: '2026-12-12T08:15:00.000Z',
};

export const MOCK_PERMISSIONS = {
  canEditPrescription: false,
  canMarkDoseTaken: false,
  canViewAdherence: true,
  canReceiveAlerts: true,
};

// Four timings, as in the backend plan ('noon' = the backend's afternoon).
export const TIMING_ORDER = ['morning', 'noon', 'evening', 'night'];

export const TIMING_WINDOWS = {
  morning: { id: 'morning', label: 'Morning', scheduledTime: '08:00', openHour: 7, dueHour: 8, endHour: 12 },
  noon: { id: 'noon', label: 'Noon', scheduledTime: '13:00', openHour: 12, dueHour: 13, endHour: 17 },
  evening: { id: 'evening', label: 'Evening', scheduledTime: '18:00', openHour: 17, dueHour: 18, endHour: 20 },
  night: { id: 'night', label: 'Night', scheduledTime: '21:00', openHour: 20, dueHour: 21, endHour: 24 },
};

export const MOCK_PRESCRIPTION = [
  {
    id: 'amoxicillin',
    name: 'Amoxicillin',
    strength: '500 mg',
    doseQty: 1,
    doseLabel: '1 tablet',
    frequency: '1-0-1',
    foodInstruction: 'after',
    foodLabel: 'After food',
    times: ['morning', 'night'],
    currentDay: 3,
    durationDays: 5,
    approvedBy: 'Pharmacist Verified',
  },
  {
    id: 'pantoprazole',
    name: 'Pantoprazole',
    strength: '40 mg',
    doseQty: 1,
    doseLabel: '1 tablet',
    frequency: '1-0-0',
    foodInstruction: 'before',
    foodLabel: 'Before food',
    times: ['morning'],
    currentDay: 3,
    durationDays: 5,
    approvedBy: 'Pharmacist Verified',
  },
  {
    id: 'cetirizine',
    name: 'Cetirizine',
    strength: '10 mg',
    doseQty: 1,
    doseLabel: '1 tablet',
    frequency: '0-0-1',
    foodInstruction: 'after',
    foodLabel: 'After food',
    times: ['night'],
    currentDay: 2,
    durationDays: 3,
    approvedBy: 'Pharmacist Verified',
  },
];

function localDateKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() - offsetDays);
  return d.toLocaleDateString('en-CA');
}

function isoAtLocalHour(offsetDays, hour, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

/**
 * Generates deterministic mock dose events for the past 6 days + today.
 * Respects clinical safety: unanswered/active reminders are marked 'unconfirmed'
 * or 'pending', never automatically classified as 'missed'.
 */
export function buildInitialMockDoseHistory() {
  const events = [];
  const now = new Date();
  const hr = now.getHours() + now.getMinutes() / 60;

  // Past 6 days (offset 6 down to 1)
  for (let offset = 6; offset >= 1; offset--) {
    const day = localDateKey(offset);
    MOCK_PRESCRIPTION.forEach((med, mIdx) => {
      med.times.forEach((slot, sIdx) => {
        const win = TIMING_WINDOWS[slot];
        const scheduledAt = isoAtLocalHour(offset, win.dueHour, 0);
        // Leave a realistic pattern of taken vs missed vs unconfirmed on past days
        const selector = (offset + mIdx + sIdx) % 6;
        const id = `evt_${day}_${med.id}_${slot}`;

        if (selector === 0) {
          events.push({
            id,
            patientId: MOCK_PATIENT.id,
            medicationId: med.id,
            medicationName: med.name,
            strength: med.strength,
            slot,
            dayKey: day,
            scheduledAt,
            takenAt: null,
            status: 'missed',
            note: 'Window closed without patient confirmation',
            synced: false,
          });
        } else {
          events.push({
            id,
            patientId: MOCK_PATIENT.id,
            medicationId: med.id,
            medicationName: med.name,
            strength: med.strength,
            slot,
            dayKey: day,
            scheduledAt,
            takenAt: isoAtLocalHour(offset, win.dueHour, 12 + mIdx * 4),
            status: 'taken',
            note: 'Confirmed by patient app',
            synced: false,
          });
        }
      });
    });
  }

  // Today (offset 0): reflect realistic time-of-day states
  const todayKey = localDateKey(0);
  MOCK_PRESCRIPTION.forEach((med, mIdx) => {
    med.times.forEach((slot) => {
      const win = TIMING_WINDOWS[slot];
      const scheduledAt = isoAtLocalHour(0, win.dueHour, 0);
      const id = `evt_${todayKey}_${med.id}_${slot}`;

      // For realistic demo: if past window, show one taken and one missed or unconfirmed
      if (hr >= win.endHour) {
        if (med.id === 'pantoprazole') {
          events.push({
            id,
            patientId: MOCK_PATIENT.id,
            medicationId: med.id,
            medicationName: med.name,
            strength: med.strength,
            slot,
            dayKey: todayKey,
            scheduledAt,
            takenAt: isoAtLocalHour(0, win.dueHour, 8),
            status: 'taken',
            note: 'Confirmed by patient app',
            synced: false,
          });
        } else {
          events.push({
            id,
            patientId: MOCK_PATIENT.id,
            medicationId: med.id,
            medicationName: med.name,
            strength: med.strength,
            slot,
            dayKey: todayKey,
            scheduledAt,
            takenAt: null,
            status: 'missed',
            note: 'Timing window elapsed without confirmation',
            synced: false,
          });
        }
      } else if (hr >= win.dueHour) {
        // Active window: unanswered reminder stays 'unconfirmed', NOT 'missed'
        events.push({
          id,
          patientId: MOCK_PATIENT.id,
          medicationId: med.id,
          medicationName: med.name,
          strength: med.strength,
          slot,
          dayKey: todayKey,
          scheduledAt,
          takenAt: null,
          status: mIdx === 0 ? 'unconfirmed' : 'unconfirmed',
          note: 'Reminder sent · awaiting patient confirmation',
          synced: false,
        });
      } else {
        events.push({
          id,
          patientId: MOCK_PATIENT.id,
          medicationId: med.id,
          medicationName: med.name,
          strength: med.strength,
          slot,
          dayKey: todayKey,
          scheduledAt,
          takenAt: null,
          status: 'pending',
          note: `Scheduled for ${win.scheduledTime}`,
          synced: false,
        });
      }
    });
  });

  return events;
}

export function buildInitialMockNotifications() {
  const todayKey = localDateKey(0);
  const nowMs = Date.now();
  return [
    {
      id: `notif_${todayKey}_missed_amox_morning`,
      patientId: MOCK_PATIENT.id,
      type: 'missed_dose',
      severity: 'warning',
      title: 'Missed Morning Dose · Amoxicillin 500 mg',
      message: 'Morning dose window (08:00–12:00) closed without confirmation. Check in with Meena before advising.',
      medicationId: 'amoxicillin',
      slot: 'morning',
      createdAt: new Date(nowMs - 45 * 60 * 1000).toISOString(),
      read: false,
      synced: false,
    },
    {
      id: `notif_${todayKey}_upcoming_night`,
      patientId: MOCK_PATIENT.id,
      type: 'upcoming_dose',
      severity: 'info',
      title: 'Night Schedule · 2 Medications Due (21:00)',
      message: 'Amoxicillin 500 mg and Cetirizine 10 mg are scheduled after food at Night.',
      medicationId: 'cetirizine',
      slot: 'night',
      createdAt: new Date(nowMs - 2 * 60 * 60 * 1000).toISOString(),
      read: false,
      synced: false,
    },
    {
      id: `notif_${todayKey}_taken_panto_morning`,
      patientId: MOCK_PATIENT.id,
      type: 'patient_activity',
      severity: 'success',
      title: 'Confirmed Taken · Pantoprazole 40 mg',
      message: 'Meena confirmed 1 tablet before food for the Morning schedule.',
      medicationId: 'pantoprazole',
      slot: 'morning',
      createdAt: new Date(nowMs - 6 * 60 * 60 * 1000).toISOString(),
      read: true,
      synced: false,
    },
  ];
}
