import React from 'react';
import { StatusIcon } from '../icons';

const STATUS_META = {
  taken: { text: 'Taken', tone: 'mint' },
  missed: { text: 'Missed', tone: 'amber-dashed' },
  unconfirmed: { text: 'Unconfirmed', tone: 'amber' },
  pending: { text: 'Pending', tone: 'neutral' },
  connected: { text: 'Connected', tone: 'mint' },
  disconnected: { text: 'Disconnected', tone: 'amber-dashed' },
};

export function StatusPill({ status, label }) {
  const meta = STATUS_META[status] || { text: status, tone: 'neutral' };
  const iconStatus = status === 'connected' ? 'taken' : status === 'disconnected' ? 'missed' : status;

  return (
    <span className={`cg-pill tone-${meta.tone}`} data-testid={`status-pill-${status}`}>
      <StatusIcon status={iconStatus} size={16} />
      <span>{label || meta.text}</span>
    </span>
  );
}
