import React from 'react';

export function TakenTickIcon({ size = 30, animate = true, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={`dd-icon dd-tick-icon ${animate ? 'dd-tick-animate' : ''} ${className}`}
      {...a11y}
    >
      <circle cx="16" cy="16" r="13" fill="#70D2BB" fillOpacity="0.22" stroke="#70D2BB" strokeWidth="2" />
      <path
        className="dd-tick-path"
        d="M10.2 16.4L14.2 20.4L22.2 11.8"
        stroke="#70D2BB"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PendingIcon({ size = 28, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`dd-icon dd-pending-icon ${className}`} {...a11y}>
      <circle cx="16" cy="16" r="12" stroke="#F3EBDD" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="4 3" />
      <path d="M16 10.5V16L19.8 18.2" stroke="#F3EBDD" strokeOpacity="0.8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DueIcon({ size = 28, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`dd-icon dd-due-icon ${className}`} {...a11y}>
      <circle className="dd-due-ring" cx="16" cy="16" r="12.5" fill="#F6C46F" fillOpacity="0.16" stroke="#F6C46F" strokeWidth="2" />
      <path d="M16 10V16.2L20 18.8" stroke="#F6C46F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.5" cy="7.5" r="3" fill="#F6C46F" />
    </svg>
  );
}

export function MissedDoseIcon({ size = 28, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`dd-icon dd-missed-icon ${className}`} {...a11y}>
      <path
        d="M14.3 5.8C15.1 4.4 17 4.4 17.8 5.8L27.2 22.8C28 24.2 27 26 25.4 26H6.7C5.1 26 4.1 24.2 4.9 22.8L14.3 5.8Z"
        fill="#F6C46F"
        fillOpacity="0.18"
        stroke="#F6C46F"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <line x1="16" y1="12" x2="16" y2="18" stroke="#F6C46F" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="16" cy="21.8" r="1.4" fill="#F6C46F" />
    </svg>
  );
}

export function ReminderIcon({ size = 24, active = false, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <path
        d="M8 12.5C8 9.2 10.7 6.5 14 6.5C17.3 6.5 20 9.2 20 12.5V16.8L22 19.5H6L8 16.8V12.5Z"
        fill={active ? '#F6C46F' : 'currentColor'}
        fillOpacity="0.2"
        stroke={active ? '#F6C46F' : 'currentColor'}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M11.8 20.5C12.2 21.8 13.1 22.5 14 22.5C14.9 22.5 15.8 21.8 16.2 20.5" stroke={active ? '#F6C46F' : 'currentColor'} strokeWidth="2" strokeLinecap="round" />
      {active && <circle cx="21" cy="7.5" r="2.8" fill="#F6C46F" />}
    </svg>
  );
}

/**
 * Treatment duration calendar icon inspired by the reference bottom-left calendar.
 */
export function DurationIcon({ size = 24, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <rect x="4" y="6" width="20" height="17" rx="4" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2" />
      <line x1="4" y1="11.5" x2="24" y2="11.5" stroke="currentColor" strokeWidth="1.8" />
      <line x1="9.5" y1="3.8" x2="9.5" y2="7.8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="18.5" y1="3.8" x2="18.5" y2="7.8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="8" y="14.5" width="3.5" height="3.5" rx="1" fill="#70D2BB" />
      <rect x="13.5" y="14.5" width="3.5" height="3.5" rx="1" fill="#70D2BB" />
      <rect x="19" y="14.5" width="2.5" height="3.5" rx="1" fill="#F6C46F" />
    </svg>
  );
}

export function OfflineSyncIcon({ size = 24, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <path
        d="M8.5 20.5H19.8C22 20.5 23.8 18.7 23.8 16.5C23.8 14.5 22.3 12.8 20.3 12.6C19.6 9.3 16.7 7 13.3 7C9.6 7 6.6 9.8 6.4 13.4C4.9 14 4 15.5 4 17.1C4 19 5.6 20.5 8.5 20.5Z"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M14 11.5V17.5M14 17.5L11.5 15M14 17.5L16.5 15" stroke="#70D2BB" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ClockIcon({ size = 18, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
      <path d="M12 7.5V12.2L15.2 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
