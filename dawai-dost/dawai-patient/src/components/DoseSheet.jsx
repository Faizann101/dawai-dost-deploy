import React from 'react';
import {
  MedicineIcon,
  TimingIcon,
  TabletQuantityIcon,
  FoodInstructionIcon,
  TakenTickIcon,
  MissedDoseIcon,
  TimeLockIcon,
  CloseIcon,
  PhoneIcon,
} from '../icons';
import { VoiceControls } from './VoiceControls';
import { DurationPips, QtyDots } from './MedicationCard';
import { buildDoseSpeech, getMedSpeechLabel, qtySpeech } from '../data/i18n';
import { qtyOf } from '../services/backend';
import { formatClockTime } from '../utils/schedule';

export function DoseSheet({
  dose,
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
  onTake,
  onClose,
  onGoCare,
}) {
  if (!dose) return null;

  const { med, slot } = dose;
  const voiceKey = `${med.id}|${slot}|sheet`;
  const medSpeech = getMedSpeechLabel(med, lang);
  const speechText = buildDoseSpeech(med, slot, status, lang);
  const takenTime = formatClockTime(record?.takenAt);

  return (
    <div
      className="dd-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${medSpeech}, ${t[slot]}`}
      data-testid="dose-sheet"
      onClick={onClose}
    >
      <div className="dd-sheet-panel dd-glass" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="dd-sheet-close"
          onClick={onClose}
          aria-label={t.cancel}
          data-testid="dose-sheet-close"
        >
          <CloseIcon size={24} />
        </button>

        <div className="dd-sheet-stage">
          <MedicineIcon medId={med.id} look={med.look} size={92} />
          <TimingIcon slot={slot} size={68} />
        </div>

        <div className="dd-sheet-pictograms">
          <span className="dd-pill-chip xlarge">
            <TabletQuantityIcon qty={qtyOf(med, slot)} size={32} label={qtySpeech(med, slot, lang)} />
            <QtyDots qty={qtyOf(med, slot)} />
          </span>

          <span className={`dd-food-chip xlarge is-${med.food}`}>
            <FoodInstructionIcon food={med.food} size={46} label={t[med.food]} />
          </span>
        </div>

        <DurationPips day={med.day} days={med.days} label={t.durationLabel} />

        <VoiceControls
          voiceKey={voiceKey}
          speechText={speechText}
          lang={lang}
          slow={slow}
          onToggleSlow={(_, txt, playing) => onToggleSlow(`${med.id}|${slot}`, txt, playing)}
          voiceState={voiceState}
          onPlay={onPlay}
          onPause={onPause}
          onReplay={onReplay}
          t={t}
        />

        {status === 'missed' ? (
          <div className="dd-sheet-missed" data-testid="sheet-missed-warning">
            <button
              type="button"
              className="dd-missed-banner"
              onClick={() => onPlay(t.advice, lang, slow, voiceKey)}
              aria-label={t.advice}
            >
              <MissedDoseIcon size={38} />
              <span className="dd-missed-ban-pill" aria-hidden="true">
                <TabletQuantityIcon qty={2} size={26} />
                <CloseIcon size={20} />
              </span>
            </button>

            <button
              type="button"
              className="dd-care-shortcut"
              onClick={() => {
                onClose();
                onGoCare();
              }}
              aria-label={t.care}
            >
              <PhoneIcon size={24} />
            </button>
          </div>
        ) : (
          <div className="dd-sheet-actions">
            <button
              type="button"
              className={`dd-primary-confirm is-${status} ${locked ? 'is-locked' : ''}`}
              disabled={status === 'taken' || locked}
              onClick={() => onTake(med, slot)}
              aria-label={status === 'taken' ? t.alreadyTaken : locked ? t.later : `${t.take}: ${medSpeech}`}
              data-testid="sheet-confirm-btn"
            >
              {locked ? (
                <TimeLockIcon size={32} />
              ) : (
                <TakenTickIcon size={38} animate={status === 'taken'} />
              )}
            </button>

            {status === 'taken' && takenTime && (
              <span className="sr-only">{`${t.taken} ${t.atTime} ${takenTime}`}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
