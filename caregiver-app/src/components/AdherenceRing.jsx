import React from 'react';

export function AdherenceRing({ percentage = 0, taken = 0, total = 0, size = 104 }) {
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentage));
  const offset = circumference * (1 - clamped / 100);

  return (
    <div
      className="cg-ring"
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Today's adherence: ${clamped}% (${taken} of ${total} doses taken)`}
      data-testid="adherence-ring"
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
          className="cg-ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={clamped >= 75 ? '#70D2BB' : '#F6C46F'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="cg-ring-label">
        <strong>{clamped}%</strong>
        <span>{taken}/{total}</span>
      </div>
    </div>
  );
}
