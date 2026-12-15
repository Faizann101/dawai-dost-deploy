import React, { useState } from 'react';
import { MedicineIcon, TimingIcon, StatusIcon } from '../icons';
import { TIMING_WINDOWS } from '../data/mockData';
import { formatShortDate, formatTime } from '../utils/format';

const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'taken', label: 'Taken' },
  { id: 'unconfirmed', label: 'Unconfirmed' },
  { id: 'pending', label: 'Pending' },
  { id: 'missed', label: 'Missed' },
];

export function HistoryView({ medications, doseHistory, summary }) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [medFilter, setMedFilter] = useState('all');

  const weekly = summary?.weekly || [];
  const filtered = doseHistory.filter((evt) => {
    const matchStatus = statusFilter === 'all' || evt.status === statusFilter;
    const matchMed = medFilter === 'all' || evt.medicationId === medFilter;
    return matchStatus && matchMed;
  });

  return (
    <div className="cg-page" data-testid="history-view">
      <div className="cg-page-head">
        <h2>History</h2>
        <span className="cg-muted">Last 7 days</span>
      </div>

      {/* 7-Day Adherence Chart */}
      <section className="cg-glass cg-card" aria-label="Weekly adherence chart" data-testid="weekly-chart">
        <div className="cg-week-chart">
          {weekly.map((day) => (
            <div key={day.dayKey} className="cg-week-col">
              <span className="cg-week-pct">{day.percentage}%</span>
              <div className="cg-week-track" title={`${day.taken}/${day.total} taken`}>
                <span
                  className={`cg-week-fill ${day.percentage === 100 ? 'is-full' : ''}`}
                  style={{ height: `${Math.max(10, day.percentage)}%` }}
                />
              </div>
              <small className="cg-week-day">{day.dayLabel}</small>
              <small className="cg-muted">{day.dateNum}</small>
            </div>
          ))}
        </div>
      </section>

      {/* Filters */}
      <section className="cg-glass cg-card" aria-label="Filters">
        <div className="cg-pill-row">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`cg-filter-pill ${statusFilter === f.id ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(f.id)}
              data-testid={`history-status-${f.id}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="cg-pill-row">
          <button
            type="button"
            className={`cg-filter-pill ${medFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setMedFilter('all')}
            data-testid="history-med-all"
          >
            All
          </button>
          {medications.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`cg-filter-pill ${medFilter === m.id ? 'is-active' : ''}`}
              onClick={() => setMedFilter(m.id)}
              data-testid={`history-med-${m.id}`}
            >
              {m.name}
            </button>
          ))}
        </div>
      </section>

      {/* Dose Log */}
      <section className="cg-glass cg-card" aria-label="Dose records">
        <div className="cg-row-between">
          <h3>Dose Log</h3>
          <span className="cg-muted">{filtered.length}</span>
        </div>

        {filtered.length === 0 ? (
          <div className="cg-empty-box" data-testid="history-empty-state">
            <StatusIcon status="pending" size={20} />
            <span>No matching records.</span>
          </div>
        ) : (
          <div className="cg-history-list">
            {filtered.map((evt) => {
              const win = TIMING_WINDOWS[evt.slot];
              return (
                <article key={evt.id} className={`cg-history-item status-${evt.status}`}>
                  <div className="cg-history-left">
                    <MedicineIcon medId={evt.medicationId} look={medications.find((m) => m.id === evt.medicationId)?.look} size={38} />
                    <TimingIcon slot={evt.slot} size={30} />
                    <div>
                      <strong>{evt.medicationName}</strong>
                      <p className="cg-muted">
                        {formatShortDate(evt.scheduledAt)} · {win?.label || evt.slot}
                      </p>
                    </div>
                  </div>

                  <div className="cg-history-right">
                    <span
                      className={`cg-pill tone-${
                        evt.status === 'taken'
                          ? 'mint'
                          : evt.status === 'missed'
                          ? 'amber-dashed'
                          : evt.status === 'unconfirmed'
                          ? 'amber'
                          : 'neutral'
                      }`}
                    >
                      <StatusIcon status={evt.status} size={14} />
                      <span>{evt.status.charAt(0).toUpperCase() + evt.status.slice(1)}</span>
                    </span>
                    <small className="cg-muted">
                      {evt.takenAt ? formatTime(evt.takenAt) : formatTime(evt.scheduledAt)}
                    </small>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
