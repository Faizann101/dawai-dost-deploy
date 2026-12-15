import React from 'react';
import { TimingIcon, TakenTickIcon, WhenNeededIcon } from '../icons';
import { MedicationCard } from './MedicationCard';

export function TimingSection({
  slot,
  items,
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
  selectedDose,
  sos = false,
}) {
  const allSlotDone = items.length > 0 && items.every(({ med }) => getStatus(med, slot) === 'taken');
  const hasDue = items.some(({ med }) => getStatus(med, slot) === 'due');

  return (
    <section
      className={`dd-timing-section is-${sos ? 'sos' : slot} ${hasDue ? 'has-due' : ''} ${allSlotDone ? 'is-complete' : ''}`}
      aria-label={sos ? t.whenNeeded : t[slot]}
      data-testid={`timing-section-${sos ? 'sos' : slot}`}
    >
      <div className="dd-timing-header">
        <div className="dd-timing-badge">
          {sos ? <WhenNeededIcon size={46} label={t.whenNeeded} /> : <TimingIcon slot={slot} size={46} label={t[slot]} />}
        </div>

        <div className="dd-timing-summary" aria-hidden="true">
          {items.length > 0 ? (
            <span className="dd-slot-dots">
              {items.map(({ med }) => {
                const st = getStatus(med, slot);
                return <i key={med.id} className={`dd-slot-dot is-${st}`} />;
              })}
            </span>
          ) : (
            <span className="dd-slot-rest-dot">
              <TakenTickIcon size={20} animate={false} />
            </span>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div
          className="dd-empty-slot"
          role="note"
          aria-label={`${t[slot]}: ${t.noDosesSlot}`}
          data-testid={`empty-slot-${slot}`}
        >
          <TimingIcon slot={slot} size={28} />
          <span className="dd-empty-dash" aria-hidden="true" />
          <TakenTickIcon size={24} animate={false} />
        </div>
      ) : (
        <div className="dd-timing-list">
          {items.map(({ med }) => {
            const st = getStatus(med, slot);
            const record = log[`${dayKey}|${med.id}|${slot}`];
            const locked = isLocked(slot);
            const voiceKey = `${med.id}|${slot}`;
            const slow = slowMap[voiceKey] ?? defaultSlow;
            const isSelected = selectedDose?.med.id === med.id && selectedDose?.slot === slot;

            return (
              <MedicationCard
                key={med.id}
                med={med}
                slot={slot}
                status={st}
                record={record}
                locked={locked}
                lang={lang}
                t={t}
                slow={slow}
                onToggleSlow={onToggleSlow}
                voiceState={voiceState}
                onPlay={onPlay}
                onPause={onPause}
                onReplay={onReplay}
                onOpen={onOpen}
                onTake={onTake}
                isSelected={isSelected}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
