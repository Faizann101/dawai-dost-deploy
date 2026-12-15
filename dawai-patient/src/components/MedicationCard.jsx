import React from 'react';
import {
  MedicineIcon,
  TabletQuantityIcon,
  FoodInstructionIcon,
  TakenTickIcon,
  PendingIcon,
  DueIcon,
  MissedDoseIcon,
  DurationIcon,
  TimeLockIcon,
} from '../icons';
import { VoiceControls } from './VoiceControls';
import { buildDoseSpeech, getMedSpeechLabel, qtySpeech } from '../data/i18n';
import { formatClockTime } from '../utils/schedule';
import { qtyOf } from '../services/backend';

export function DurationPips({ day, days, label }) {
  const safeDays = Math.max(1, days || 1);
  const safeDay = Math.min(safeDays, Math.max(0, day || 0));
  return (
    <span className="dd-duration-pips" role="img" aria-label={`${label}: ${safeDay} / ${safeDays}`}>
      <DurationIcon size={16} />
      <span className="dd-pip-track" aria-hidden="true">
        {Array.from({ length: safeDays }, (_, i) => (
          <i key={i} className={`dd-pip ${i < safeDay ? 'is-filled' : ''}`} />
        ))}
      </span>
    </span>
  );
}

/** One dot per unit; a half dot for ½. */
export function QtyDots({ qty }) {
  const whole = Math.floor(qty);
  const half = qty - whole >= 0.5;
  return (
    <span className="dd-qty-dots" aria-hidden="true">
      {Array.from({ length: whole }, (_, i) => (
        <i key={i} />
      ))}
      {half && <i className="is-half" />}
    </span>
  );
}

export function StatusBadge({ status, takenAt, t }) {
  const timeStr = status === 'taken' ? formatClockTime(takenAt) : '';

  if (status === 'taken') {
    return (
      <span className="dd-status-pill is-taken" data-testid="dose-status-taken">
        <TakenTickIcon size={28} label={t.taken} />
        {timeStr && (
          <span className="sr-only">{`${t.atTime} ${timeStr}`}</span>
        )}
      </span>
    );
  }

  if (status === 'missed') {
    return (
      <span className="dd-status-pill is-missed" data-testid="dose-status-missed">
        <MissedDoseIcon size={28} label={t.missed} />
      </span>
    );
  }

  if (status === 'due') {
    return (
      <span className="dd-status-pill is-due" data-testid="dose-status-due">
        <DueIcon size={28} label={t.due} />
      </span>
    );
  }

  return (
    <span className="dd-status-pill is-pending" data-testid="dose-status-pending">
      <PendingIcon size={28} label={t.pending} />
    </span>
  );
}

export function MedicationCard({
  med,
  slot,
  status,
  record,
  locked,
  lang,
  t,
  slow,
  onToggleSlow,
  voiceState,
  onPlay,
  onPause,
  onReplay,
  onOpen,
  onTake,
  isSelected = false,
}) {
  const voiceKey = `${med.id}|${slot}`;
  const speechText = buildDoseSpeech(med, slot, status, lang);
  const medSpeechName = getMedSpeechLabel(med, lang);
  const qty = qtyOf(med, slot);
  const qtyText = med.asNeeded ? t.whenNeeded : qtySpeech(med, slot, lang);
  const statusLabel = t[status] || status;
  const fullAria = `${medSpeechName}, ${t[slot]}, ${qtyText}, ${t[med.food] || ''}, ${statusLabel}`;

  return (
    <article
      className={`dd-med-card is-${status} ${isSelected ? 'is-selected' : ''}`}
      data-testid={`med-card-${med.id}-${slot}`}
    >
      <div
        role="button"
        tabIndex={0}
        className="dd-med-main"
        aria-label={fullAria}
        onClick={() => onOpen({ med, slot })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen({ med, slot });
          }
        }}
      >
        <div className="dd-med-identity">
          <MedicineIcon medId={med.id} look={med.look} size={50} />
        </div>

        <div className="dd-med-visuals">
          <div className="dd-visual-row">
            <span className="dd-pill-chip" aria-hidden="true">
              <TabletQuantityIcon qty={qty} size={24} />
              <QtyDots qty={qty} />
            </span>

            <span className={`dd-food-chip is-${med.food}`} aria-hidden="true">
              <FoodInstructionIcon food={med.food} size={32} />
            </span>
          </div>

          <div className="dd-visual-row">
            <DurationPips day={med.day} days={med.days} label={t.durationLabel} />
          </div>
        </div>

        <div className="dd-med-status">
          <StatusBadge status={status} takenAt={record?.takenAt} t={t} />
        </div>
      </div>

      <div className="dd-med-controls">
        <VoiceControls
          voiceKey={voiceKey}
          speechText={speechText}
          lang={lang}
          slow={slow}
          onToggleSlow={onToggleSlow}
          voiceState={voiceState}
          onPlay={onPlay}
          onPause={onPause}
          onReplay={onReplay}
          t={t}
          compact
        />

        <div className="dd-med-action">
          {status === 'taken' ? (
            <button
              type="button"
              className="dd-take-mini is-taken"
              disabled
              aria-label={t.alreadyTaken}
              data-testid={`take-btn-${med.id}-${slot}`}
            >
              <TakenTickIcon size={22} animate={false} />
            </button>
          ) : status === 'missed' ? (
            <button
              type="button"
              className="dd-take-mini is-missed"
              onClick={() => onOpen({ med, slot })}
              aria-label={t.advice}
              data-testid={`missed-btn-${med.id}-${slot}`}
            >
              <MissedDoseIcon size={22} />
            </button>
          ) : locked ? (
            <button
              type="button"
              className="dd-take-mini is-locked"
              onClick={() => onOpen({ med, slot })}
              aria-label={t.later}
              data-testid={`locked-btn-${med.id}-${slot}`}
            >
              <TimeLockIcon size={20} />
            </button>
          ) : (
            <button
              type="button"
              className="dd-take-mini is-ready"
              onClick={() => onTake(med, slot)}
              aria-label={`${t.take}: ${medSpeechName}`}
              data-testid={`take-btn-${med.id}-${slot}`}
            >
              <TakenTickIcon size={22} animate={false} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
