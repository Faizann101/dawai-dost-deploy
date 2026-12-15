import React from 'react';
import { MedicineIcon, TimingIcon, FoodIcon, LockIcon } from '../icons';
import { TIMING_ORDER, TIMING_WINDOWS } from '../data/mockData';

export function ScheduleView({ medications, permissions }) {
  const canEdit = Boolean(permissions?.canEditPrescription);

  return (
    <div className="cg-page" data-testid="schedule-view">
      <div className="cg-page-head">
        <h2>Schedule</h2>
        <span className="cg-readonly-badge" data-testid="schedule-readonly-badge">
          <LockIcon size={13} />
          <span>{canEdit ? 'Editable' : 'Read-Only'}</span>
        </span>
      </div>

      {/* Morning, Noon, Night vertical sections (matches patient orientation) */}
      <div className="cg-timing-stack">
        {TIMING_ORDER.map((slot) => {
          const win = TIMING_WINDOWS[slot];
          const slotMeds = medications.filter((m) => m.times.includes(slot));

          return (
            <section
              key={slot}
              className={`cg-glass cg-card cg-slot-panel slot-${slot}`}
              aria-label={`${win.label} schedule`}
              data-testid={`cg-slot-${slot}`}
            >
              <div className="cg-row-between">
                <div className="cg-row-gap">
                  <TimingIcon slot={slot} size={36} />
                  <div>
                    <h3>{win.label}</h3>
                    <small className="cg-muted">{win.scheduledTime}</small>
                  </div>
                </div>
                <span className="cg-chip">{slotMeds.length}</span>
              </div>

              {slotMeds.length === 0 ? (
                <div className="cg-empty-inline">
                  <span>No doses at {win.label}.</span>
                </div>
              ) : (
                <div className="cg-med-stack">
                  {slotMeds.map((med) => (
                    <div key={`${slot}-${med.id}`} className="cg-med-row">
                      <MedicineIcon medId={med.id} look={med.look} size={42} />
                      <div className="cg-med-details">
                        <strong>
                          {med.name} <span>{med.strength}</span>
                        </strong>
                        <div className="cg-med-sub">
                          <span>{med.doseLabel}</span>
                          <span>·</span>
                          <span className="cg-food-inline">
                            <FoodIcon type={med.foodInstruction} size={20} />
                            {med.foodLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Prescribed Medicines Course Progress */}
      <section className="cg-glass cg-card" aria-label="Prescribed medicines">
        <h3>Medicines</h3>
        <div className="cg-rx-list">
          {medications.map((med) => {
            const pct = Math.round((med.currentDay / med.durationDays) * 100);
            return (
              <article key={med.id} className="cg-rx-item" data-testid={`rx-card-${med.id}`}>
                <div className="cg-rx-left">
                  <MedicineIcon medId={med.id} look={med.look} size={44} />
                  <div>
                    <h4>
                      {med.name}
                      {med.strength ? ` · ${med.strength}` : ''}
                    </h4>
                    <p className="cg-muted">
                      {med.doseLabel} · {med.frequency} · {med.foodLabel}
                    </p>
                  </div>
                </div>

                <div className="cg-row-between">
                  <div className="cg-slot-badges">
                    {TIMING_ORDER.map((slot) => (
                      <span
                        key={slot}
                        className={`cg-mini-slot ${med.times.includes(slot) ? 'is-on' : ''}`}
                      >
                        {TIMING_WINDOWS[slot].label}
                      </span>
                    ))}
                  </div>
                  <small className="cg-muted">
                    Day {med.currentDay}/{med.durationDays}
                  </small>
                </div>

                <div className="cg-duration-bar">
                  <div className="cg-bar-track">
                    <span className="cg-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
