import React from 'react';

export function HomeIcon({ size = 24, active = false, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <path
        d="M5 13L14 5.5L23 13V22C23 22.8 22.3 23.5 21.5 23.5H6.5C5.7 23.5 5 22.8 5 22V13Z"
        fill={active ? '#70D2BB' : 'currentColor'}
        fillOpacity={active ? '0.24' : '0.1'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M11.5 23.5V17C11.5 15.9 12.4 15 13.5 15H14.5C15.6 15 16.5 15.9 16.5 17V23.5" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function HistoryIcon({ size = 24, active = false, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <rect
        x="4.5"
        y="5.5"
        width="19"
        height="18"
        rx="4"
        fill={active ? '#70D2BB' : 'currentColor'}
        fillOpacity={active ? '0.2' : '0.08'}
        stroke="currentColor"
        strokeWidth="2"
      />
      <line x1="9.5" y1="18.5" x2="9.5" y2="14.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="14" y1="18.5" x2="14" y2="10.5" stroke={active ? '#70D2BB' : 'currentColor'} strokeWidth="2.4" strokeLinecap="round" />
      <line x1="18.5" y1="18.5" x2="18.5" y2="12.5" stroke="#F6C46F" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function CaregiverIcon({ size = 24, active = false, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      {/* Heart held gently */}
      <path
        d="M14 14.8C14 14.8 9.2 11.7 9.2 8.7C9.2 7.2 10.4 6 11.9 6C12.9 6 13.6 6.5 14 7.2C14.4 6.5 15.1 6 16.1 6C17.6 6 18.8 7.2 18.8 8.7C18.8 11.7 14 14.8 14 14.8Z"
        fill={active ? '#F6C46F' : '#70D2BB'}
        fillOpacity="0.35"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* Supportive hands / arc */}
      <path
        d="M5.5 18C7 16.2 9.2 16 11 17.5L13.2 19.3C13.7 19.7 14.3 19.7 14.8 19.3L17 17.5C18.8 16 21 16.2 22.5 18"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M6.5 22.5H21.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function SettingsIcon({ size = 24, active = false, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <line x1="5.5" y1="9.5" x2="22.5" y2="9.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="10.5" cy="9.5" r="2.8" fill={active ? '#70D2BB' : '#123437'} stroke="currentColor" strokeWidth="2" />
      <line x1="5.5" y1="18.5" x2="22.5" y2="18.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="17.5" cy="18.5" r="2.8" fill={active ? '#F6C46F' : '#123437'} stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function AutoVoiceIcon({ size = 24, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <path d="M6 11.5H9.5L14.5 7.5V20.5L9.5 16.5H6V11.5Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M18 10.5C19.3 11.8 19.3 16.2 18 17.5" stroke="#70D2BB" strokeWidth="2" strokeLinecap="round" />
      <path d="M21 8C23.5 10.8 23.5 17.2 21 20" stroke="#F6C46F" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function DemoModeIcon({ size = 24, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <circle cx="14" cy="14" r="9.5" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2.5" />
      <path d="M14 9V14L17.5 16" stroke="#F6C46F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="21" cy="7" r="2.5" fill="#70D2BB" />
    </svg>
  );
}

export function ResetQrIcon({ size = 22, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <path d="M4.5 12C4.5 7.86 7.86 4.5 12 4.5C15.1 4.5 17.76 6.38 18.9 9.06" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M19.5 12C19.5 16.14 16.14 19.5 12 19.5C8.9 19.5 6.24 17.62 5.1 14.94" stroke="#70D2BB" strokeWidth="2" strokeLinecap="round" />
      <path d="M19.5 5.5V9.5H15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.5 18.5V14.5H8.5" stroke="#70D2BB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LanguageIcon({ size = 26, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <circle cx="14" cy="14" r="9.5" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="2" />
      <ellipse cx="14" cy="14" rx="4.2" ry="9.5" stroke="#70D2BB" strokeWidth="1.8" />
      <line x1="5" y1="11" x2="23" y2="11" stroke="currentColor" strokeOpacity="0.85" strokeWidth="1.6" />
      <line x1="5" y1="17" x2="23" y2="17" stroke="currentColor" strokeOpacity="0.85" strokeWidth="1.6" />
      <circle cx="21.5" cy="6.5" r="2.5" fill="#F6C46F" />
    </svg>
  );
}
