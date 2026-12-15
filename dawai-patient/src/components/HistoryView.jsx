import React from 'react';
import {
  HistoryIcon,
  MedicineIcon,
  TimingIcon,
  OfflineSyncIcon,
} from '../icons';
import { DurationPips, StatusBadge } from './MedicationCard';
import { getDayKey, makeDoseKey } from '../utils/schedule';
import { countUnsynced } from '../services';

export function HistoryView({ meds, today, log, getStatus, t }) {
  const unsyncedCount = countUnsynced(log);
  const daysBack = [6, 5, 4, 3, 2, 1, 0];

  return (
    <div className="dd-history" data-testid="history-view">
      <div className="dd-section-title-icon">
        <HistoryIcon size={34} active label={t.week} />
      </div>

      <section className="dd-glass dd-chart-card" aria-label={t.week}>
        <div className="dd-chart">
          {daysBack.map((offset) => {
            const dKey = getDayKey(offset);
            const taken = today.filter(({ med, slot }) => Boolean(log[makeDoseKey(dKey, med.id, slot)])).length;
            const total = Math.max(1, today.length);
            const pct = Math.round((taken / total) * 100);
            const isToday = offset === 0;

            return (
              <div
                key={offset}
                className={`dd-chart-col ${isToday ? 'is-today' : ''}`}
                aria-label={`${dKey}: ${taken} / ${today.length}`}
              >
                <div className="dd-chart-track" aria-hidden="true">
                  <span
                    className={`dd-chart-fill ${taken === today.length ? 'is-full' : ''}`}
                    style={{ height: `${Math.max(8, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="dd-history-list" aria-label={t.history}>
        {today.map(({ med, slot }) => {
          const st = getStatus(med, slot);
          const rec = log[makeDoseKey(getDayKey(0), med.id, slot)];
          return (
            <div key={`${med.id}-${slot}`} className={`dd-glass dd-history-row is-${st}`}>
              <div className="dd-history-left">
                <MedicineIcon medId={med.id} look={med.look} size={42} />
                <TimingIcon slot={slot} size={36} />
              </div>
              <StatusBadge status={st} takenAt={rec?.takenAt} t={t} />
            </div>
          );
        })}
      </section>

      <section className="dd-duration-list" aria-label={t.days}>
        {meds.map((med) => (
          <div key={med.id} className="dd-glass dd-duration-row">
            <MedicineIcon medId={med.id} look={med.look} size={40} />
            <div className="dd-duration-right">
              <DurationPips day={med.day} days={med.days} label={t.durationLabel} />
            </div>
          </div>
        ))}
      </section>

      <div
        className="dd-glass dd-offline-chip"
        role="status"
        aria-label={`${t.offline}: ${unsyncedCount}`}
        data-testid="unsynced-count"
      >
        <OfflineSyncIcon size={26} />
        <span className="dd-qty-dots" aria-hidden="true">
          {Array.from({ length: Math.min(unsyncedCount, 10) }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      </div>
    </div>
  );
}
