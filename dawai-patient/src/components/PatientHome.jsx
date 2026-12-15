import React from 'react';
import {
  DawaiMascot,
  MedicineIcon,
  TimingIcon,
  FoodInstructionIcon,
  TabletQuantityIcon,
  TakenTickIcon,
  MissedDoseIcon,
  TimeLockIcon,
  ReminderIcon,
} from '../icons';
import { ProgressRing } from './ProgressRing';
import { TimingSection } from './TimingSection';
import { VoiceControls } from './VoiceControls';
import { DurationPips, QtyDots, StatusBadge } from './MedicationCard';
import { qtyOf } from '../services/backend';
import { TIMING_ORDER } from '../data/mock';
import { buildDoseSpeech, buildSummarySpeech, getMedSpeechLabel } from '../data/i18n';

export function PatientHome({
  user,
  today,
  sos = [],
  sosSlot,
  doneCount,
  nextDose,
  selectedDose,
  log,
  dayKey,
  getStatus,
  isLocked,
  lang,
  t,
  slowMap,
  defaultSlow,
  onToggleSlow,
  voiceState,
  onPlay,
  onPause,
  onReplay,
  onOpen,
  onTake,
}) {
  const allDone = today.length > 0 && doneCount >= today.length;
  const heroDose = selectedDose || nextDose || today[0];
  const heroStatus = heroDose ? getStatus(heroDose.med, heroDose.slot) : null;
  const heroRecord = heroDose ? log[`${dayKey}|${heroDose.med.id}|${heroDose.slot}`] : null;
  const heroLocked = heroDose ? isLocked(heroDose.slot) : false;
  const heroVoiceKey = heroDose ? `${heroDose.med.id}|${heroDose.slot}` : 'summary';
  const heroSlow = heroDose ? (slowMap[heroVoiceKey] ?? defaultSlow) : defaultSlow;
  const heroSpeech = heroDose
    ? buildDoseSpeech(heroDose.med, heroDose.slot, heroStatus, lang)
    : '';

  const isSpeakingAny = voiceState.status === 'playing';
  const hasDueNow = today.some((d) => getStatus(d.med, d.slot) === 'due');

  const handleMascotTap = () => {
    const nextWithStatus = nextDose
      ? { ...nextDose, status: getStatus(nextDose.med, nextDose.slot) }
      : null;
    const summary = buildSummarySpeech(user.name, doneCount, today.length, nextWithStatus, lang);
    onPlay(summary, lang, defaultSlow, 'mascot-summary');
  };

  return (
    <div className="dd-home">
      <header className="dd-home-header dd-glass">
        <button
          type="button"
          className="dd-mascot-btn"
          onClick={handleMascotTap}
          aria-label={`${t.hello} ${user.name}. ${t.mascotLabel}`}
          data-testid="mascot-btn"
        >
          <DawaiMascot
            size={66}
            mood={isSpeakingAny ? 'speaking' : allDone ? 'happy' : 'calm'}
          />
          {hasDueNow && (
            <span className="dd-mascot-bell" aria-hidden="true">
              <ReminderIcon size={18} active />
            </span>
          )}
        </button>

        <div className="dd-header-metrics">
          <div className="dd-today-pips" aria-hidden="true">
            {today.map(({ med, slot }) => {
              const st = getStatus(med, slot);
              return <span key={`${med.id}-${slot}`} className={`dd-mini-pill is-${st}`} />;
            })}
          </div>
          <ProgressRing done={doneCount} total={today.length} label={t.progressLabel} />
        </div>
      </header>

      {heroDose && (
        <section
          className={`dd-hero-card dd-glass is-${heroStatus}`}
          aria-label={`${getMedSpeechLabel(heroDose.med, lang)}, ${t[heroDose.slot]}`}
          data-testid="hero-dose-card"
        >
          <div
            role="button"
            tabIndex={0}
            className="dd-hero-top"
            onClick={() => onOpen(heroDose)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpen(heroDose);
              }
            }}
          >
            <div className="dd-hero-icons">
              <MedicineIcon medId={heroDose.med.id} look={heroDose.med.look} size={60} />
              <TimingIcon slot={heroDose.slot} size={46} />
            </div>

            <div className="dd-hero-meta">
              <div className="dd-visual-row">
                <span className="dd-pill-chip large">
                  <TabletQuantityIcon qty={qtyOf(heroDose.med, heroDose.slot)} size={26} />
                  <QtyDots qty={qtyOf(heroDose.med, heroDose.slot)} />
                </span>
                <span className={`dd-food-chip large is-${heroDose.med.food}`}>
                  <FoodInstructionIcon food={heroDose.med.food} size={36} />
                </span>
              </div>
              <DurationPips
                day={heroDose.med.day}
                days={heroDose.med.days}
                label={t.durationLabel}
              />
            </div>

            <StatusBadge status={heroStatus} takenAt={heroRecord?.takenAt} t={t} />
          </div>

          <div className="dd-hero-footer">
            <VoiceControls
              voiceKey={`${heroVoiceKey}-hero`}
              speechText={heroSpeech}
              lang={lang}
              slow={heroSlow}
              onToggleSlow={(_, txt, playing) => onToggleSlow(heroVoiceKey, txt, playing)}
              voiceState={voiceState}
              onPlay={(txt, l, sl) => onPlay(txt, l, sl, `${heroVoiceKey}-hero`)}
              onPause={() => onPause(`${heroVoiceKey}-hero`)}
              onReplay={(txt, l, sl) => onReplay(txt, l, sl, `${heroVoiceKey}-hero`)}
              t={t}
            />

            {heroStatus === 'taken' ? (
              <button
                type="button"
                className="dd-hero-confirm is-taken"
                disabled
                aria-label={t.alreadyTaken}
                data-testid="hero-confirm-btn"
              >
                <TakenTickIcon size={28} animate={false} />
              </button>
            ) : heroStatus === 'missed' ? (
              <button
                type="button"
                className="dd-hero-confirm is-missed"
                onClick={() => onOpen(heroDose)}
                aria-label={t.advice}
                data-testid="hero-missed-btn"
              >
                <MissedDoseIcon size={28} />
              </button>
            ) : heroLocked ? (
              <button
                type="button"
                className="dd-hero-confirm is-locked"
                onClick={() => onOpen(heroDose)}
                aria-label={t.later}
                data-testid="hero-locked-btn"
              >
                <TimeLockIcon size={24} />
              </button>
            ) : (
              <button
                type="button"
                className="dd-hero-confirm is-ready"
                onClick={() => onTake(heroDose.med, heroDose.slot)}
                aria-label={`${t.take}: ${getMedSpeechLabel(heroDose.med, lang)}`}
                data-testid="hero-confirm-btn"
              >
                <TakenTickIcon size={28} animate={false} />
              </button>
            )}
          </div>
        </section>
      )}

      <div className="dd-timings-stack">
        {TIMING_ORDER.filter((slot) => slot !== 'evening' || today.some((d) => d.slot === 'evening')).map((slot) => (
          <TimingSection
            key={slot}
            slot={slot}
            items={today.filter((item) => item.slot === slot)}
            log={log}
            dayKey={dayKey}
            getStatus={getStatus}
            isLocked={isLocked}
            lang={lang}
            t={t}
            slowMap={slowMap}
            defaultSlow={defaultSlow}
            onToggleSlow={onToggleSlow}
            voiceState={voiceState}
            onPlay={onPlay}
            onPause={onPause}
            onReplay={onReplay}
            onOpen={onOpen}
            onTake={onTake}
            selectedDose={selectedDose}
          />
        ))}
        {sos.length > 0 && (
          <TimingSection
            slot={sosSlot}
            sos
            items={sos}
            log={log}
            dayKey={dayKey}
            getStatus={getStatus}
            isLocked={() => false}
            lang={lang}
            t={t}
            slowMap={slowMap}
            defaultSlow={defaultSlow}
            onToggleSlow={onToggleSlow}
            voiceState={voiceState}
            onPlay={onPlay}
            onPause={onPause}
            onReplay={onReplay}
            onOpen={onOpen}
            onTake={onTake}
            selectedDose={selectedDose}
          />
        )}
      </div>
    </div>
  );
}
