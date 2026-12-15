import React from 'react';
import { TakenTickIcon } from '../icons';

export function ProgressRing({ done, total, label }) {
  const size = 76;
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.min(1, done / total) : 0;
  const offset = circumference * (1 - ratio);
  const allDone = total > 0 && done >= total;

  return (
    <div
      className={`dd-progress-ring ${allDone ? 'is-complete' : ''}`}
      role="progressbar"
      aria-valuenow={done}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-label={`${label}: ${done} / ${total}`}
      data-testid="daily-progress-ring"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(243, 235, 221, 0.14)"
          strokeWidth={stroke}
        />
        <circle
          className="dd-progress-arc"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={allDone ? '#70D2BB' : '#F6C46F'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="dd-progress-center" aria-hidden="true">
        {allDone ? (
          <TakenTickIcon size={26} animate={false} />
        ) : (
          <span className="dd-qty-dots" aria-hidden="true">
            {Array.from({ length: Math.max(0, total - done) }, (_, i) => (
              <i key={i} />
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
