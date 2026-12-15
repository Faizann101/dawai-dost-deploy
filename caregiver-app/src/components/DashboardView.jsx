import React from 'react';
import {
  MedicineIcon,
  TimingIcon,
  FoodIcon,
  PhoneIcon,
  StatusIcon,
  AlertsNavIcon,
} from '../icons';
import { AdherenceRing } from './AdherenceRing';
import { StatusPill } from './StatusPill';
import { formatRelativeTime } from '../utils/format';

export function DashboardView({
  patient,
  connection,
  summary,
  notifications,
  onNavigate,
  onMarkNotificationRead,
}) {
  const counts = summary?.counts || { taken: 0, pending: 0, unconfirmed: 0, missed: 0, total: 0 };
  const nextDose = summary?.nextDose || null;
  const importantAlerts = notifications.filter((n) => !n.read || n.severity === 'warning').slice(0, 2);

  return (
    <div className="cg-page" data-testid="dashboard-view">
      {/* Patient + Adherence Ring Hero */}
      <section className="cg-glass cg-card" aria-label="Today summary">
        <div className="cg-hero-summary">
          <div className="cg-avatar-block">
            <span className="cg-avatar-circle" aria-hidden="true">
              {patient.name.slice(0, 1)}
            </span>
            <div>
              <h3>{patient.name}</h3>
              <p className="cg-muted">{patient.relationship} · {patient.languageLabel}</p>
              <div style={{ marginTop: 6 }}>
                <StatusPill status={connection?.status || 'connected'} />
              </div>
            </div>
          </div>

          <AdherenceRing
            percentage={summary?.adherenceRate ?? 0}
            taken={counts.taken}
            total={counts.total}
            size={78}
          />
        </div>

        <div className="cg-row-between">
          <span className="cg-chip">{patient.treatmentWindow}</span>
          <a className="cg-btn cg-btn-mint" href={`tel:${patient.phone.replace(/\s+/g, '')}`}>
            <PhoneIcon size={16} />
            <span>Call {patient.name}</span>
          </a>
        </div>
      </section>

      {/* 4 Compact Status Tiles */}
      <section className="cg-stats-grid" aria-label="Dose counts">
        <div className="cg-glass cg-stat-card tone-mint" data-testid="stat-taken">
          <StatusIcon status="taken" size={18} />
          <strong>{counts.taken}</strong>
          <span>Taken</span>
        </div>

        <div className="cg-glass cg-stat-card tone-neutral" data-testid="stat-pending">
          <StatusIcon status="pending" size={18} />
          <strong>{counts.pending}</strong>
          <span>Pending</span>
        </div>

        <div className="cg-glass cg-stat-card tone-amber" data-testid="stat-unconfirmed">
          <StatusIcon status="unconfirmed" size={18} />
          <strong>{counts.unconfirmed}</strong>
          <span>Unconf.</span>
        </div>

        <div className="cg-glass cg-stat-card tone-amber-dashed" data-testid="stat-missed">
          <StatusIcon status="missed" size={18} />
          <strong>{counts.missed}</strong>
          <span>Missed</span>
        </div>
      </section>

      {/* Next Scheduled Dose */}
      <section className="cg-glass cg-card" aria-label="Next dose" data-testid="next-dose-card">
        <div className="cg-row-between">
          <h3>Next Dose</h3>
          {nextDose ? <StatusPill status={nextDose.status} /> : <StatusPill status="taken" label="Done" />}
        </div>

        {nextDose && nextDose.medication ? (
          <div className="cg-next-dose-body">
            <div className="cg-next-icons">
              <MedicineIcon medId={nextDose.medication.id} look={nextDose.medication.look} size={46} />
              <TimingIcon slot={nextDose.slot} size={36} />
            </div>
            <div className="cg-next-info">
              <strong>
                {nextDose.medication.name} {nextDose.medication.strength}
              </strong>
              <span className="cg-muted">
                {nextDose.timing?.label} ({nextDose.timing?.scheduledTime}) · {nextDose.medication.doseLabel}
              </span>
              <span className="cg-food-row">
                <FoodIcon type={nextDose.medication.foodInstruction} size={22} />
                <span>{nextDose.medication.foodLabel}</span>
              </span>
            </div>
          </div>
        ) : (
          <div className="cg-empty-inline">
            <StatusIcon status="taken" size={20} />
            <span>No remaining doses today.</span>
          </div>
        )}
      </section>

      {/* Important Alerts */}
      <section className="cg-glass cg-card" aria-label="Alerts" data-testid="important-alerts-card">
        <div className="cg-row-between">
          <div className="cg-row-gap">
            <AlertsNavIcon size={19} />
            <h3>Alerts</h3>
          </div>
          <button
            type="button"
            className="cg-link-btn"
            onClick={() => onNavigate('alerts')}
            data-testid="dash-view-all-alerts-btn"
          >
            See all ({notifications.length})
          </button>
        </div>

        {importantAlerts.length === 0 ? (
          <div className="cg-empty-inline">
            <StatusIcon status="taken" size={18} />
            <span>No unread alerts.</span>
          </div>
        ) : (
          <ul className="cg-alert-list">
            {importantAlerts.map((alert) => (
              <li
                key={alert.id}
                className={`cg-alert-item sev-${alert.severity} ${alert.read ? 'is-read' : 'is-unread'}`}
              >
                <div className="cg-row-between">
                  <strong>{alert.title}</strong>
                  <small className="cg-muted">{formatRelativeTime(alert.createdAt)}</small>
                </div>
                <p>{alert.message}</p>
                {!alert.read && (
                  <div className="cg-row-between">
                    <span />
                    <button
                      type="button"
                      className="cg-chip-btn"
                      onClick={() => onMarkNotificationRead(alert.id, true)}
                      data-testid={`dash-mark-read-${alert.id}`}
                    >
                      Mark read
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
