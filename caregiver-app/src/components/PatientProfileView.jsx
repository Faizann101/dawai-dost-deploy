import React from 'react';
import { PhoneIcon, LinkIcon, MedicineIcon } from '../icons';
import { StatusPill } from './StatusPill';
import { formatShortDate } from '../utils/format';

export function PatientProfileView({
  patient,
  caregiver,
  connection,
  medications,
  onNavigate,
}) {
  return (
    <div className="cg-page" data-testid="patient-profile-view">
      <div className="cg-page-head">
        <h2>Patient</h2>
        <StatusPill status={connection?.status || 'connected'} />
      </div>

      <section className="cg-glass cg-card">
        <div className="cg-avatar-block">
          <span className="cg-avatar-circle" aria-hidden="true">
            {patient.name.slice(0, 1)}
          </span>
          <div>
            <h3>{patient.name}</h3>
            <p className="cg-muted">{patient.id} · {patient.relationship}</p>
          </div>
        </div>

        <div className="cg-detail-grid">
          <div className="cg-detail-item">
            <small className="cg-muted">Caregiver</small>
            <strong>{caregiver.name}</strong>
          </div>
          <div className="cg-detail-item">
            <small className="cg-muted">Language</small>
            <strong>{patient.languageLabel}</strong>
          </div>
          <div className="cg-detail-item">
            <small className="cg-muted">Pharmacy</small>
            <strong>{patient.pharmacyName}</strong>
          </div>
          <div className="cg-detail-item">
            <small className="cg-muted">Connected</small>
            <strong>{formatShortDate(patient.connectedAt)}</strong>
          </div>
        </div>

        <a
          className="cg-btn cg-btn-mint"
          href={`tel:${patient.phone.replace(/\s+/g, '')}`}
          data-testid="profile-call-btn"
        >
          <PhoneIcon size={17} />
          <span>Call {patient.name} ({patient.phone})</span>
        </a>

        <button
          type="button"
          className="cg-btn cg-btn-ghost"
          onClick={() => onNavigate('settings')}
          data-testid="profile-manage-conn-btn"
        >
          <LinkIcon size={17} />
          <span>Connection Settings</span>
        </button>
      </section>

      <section className="cg-glass cg-card" aria-label="Current treatment">
        <h3>Active Medicines</h3>
        <div className="cg-med-stack">
          {medications.map((med) => (
            <div key={med.id} className="cg-med-row">
              <MedicineIcon medId={med.id} look={med.look} size={40} />
              <div className="cg-med-details">
                <strong>
                  {med.name} <span>{med.strength}</span>
                </strong>
                <small className="cg-muted">
                  {med.frequency} · {med.foodLabel} · Day {med.currentDay}/{med.durationDays}
                </small>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
