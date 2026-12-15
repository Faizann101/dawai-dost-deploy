import React from 'react';
import { PlanIcon, foodSvg, getVisual } from '../services/visual';

export function BrandHeartIcon({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="32" height="32" rx="10" fill="#174448" stroke="#70D2BB" strokeOpacity="0.5" strokeWidth="1.5" />
      <path d="M18 19.5C18 19.5 11.8 15.5 11.8 11.6C11.8 9.6 13.4 8 15.4 8C16.6 8 17.5 8.6 18 9.5C18.5 8.6 19.4 8 20.6 8C22.6 8 24.2 9.6 24.2 11.6C24.2 15.5 18 19.5 18 19.5Z" fill="#F6C46F" />
      <path d="M8 23.5C10 21.2 12.6 21 15 23L17.2 24.8C17.7 25.2 18.3 25.2 18.8 24.8L21 23C23.4 21 26 21.2 28 23.5" stroke="#70D2BB" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DashboardNavIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="3.5" width="7.5" height="8.5" rx="2.2" stroke="currentColor" strokeWidth="1.9" />
      <rect x="13" y="3.5" width="7.5" height="5.5" rx="2.2" stroke="#70D2BB" strokeWidth="1.9" />
      <rect x="13" y="11" width="7.5" height="9.5" rx="2.2" stroke="currentColor" strokeWidth="1.9" />
      <rect x="3.5" y="14" width="7.5" height="6.5" rx="2.2" stroke="#F6C46F" strokeWidth="1.9" />
    </svg>
  );
}

export function ScheduleNavIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="16" rx="3.5" stroke="currentColor" strokeWidth="1.9" />
      <line x1="3.5" y1="9.5" x2="20.5" y2="9.5" stroke="currentColor" strokeWidth="1.8" />
      <line x1="8" y1="2.8" x2="8" y2="6.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <line x1="16" y1="2.8" x2="16" y2="6.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <rect x="7.5" y="12.8" width="3.5" height="3.5" rx="1" fill="#70D2BB" />
      <rect x="13" y="12.8" width="3.5" height="3.5" rx="1" fill="#F6C46F" />
    </svg>
  );
}

export function HistoryNavIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="4" width="17" height="16" rx="3.5" stroke="currentColor" strokeWidth="1.9" />
      <line x1="8" y1="16" x2="8" y2="12.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="12" y1="16" x2="12" y2="8.5" stroke="#70D2BB" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="16" y1="16" x2="16" y2="10.5" stroke="#F6C46F" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function AlertsNavIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6.5 10.5C6.5 7.46 8.96 5 12 5C15.04 5 17.5 7.46 17.5 10.5V14.5L19.5 17H4.5L6.5 14.5V10.5Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
      <path d="M10 18.2C10.4 19.3 11.1 20 12 20C12.9 20 13.6 19.3 14 18.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function ProfileNavIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.5" stroke="currentColor" strokeWidth="1.9" />
      <path d="M5.5 19.5C5.5 16.2 8.4 14 12 14C15.6 14 18.5 16.2 18.5 19.5" stroke="#70D2BB" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function SettingsNavIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <line x1="4" y1="8.5" x2="20" y2="8.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="9.5" cy="8.5" r="2.4" fill="#123437" stroke="#70D2BB" strokeWidth="1.9" />
      <line x1="4" y1="15.5" x2="20" y2="15.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="14.5" cy="15.5" r="2.4" fill="#123437" stroke="#F6C46F" strokeWidth="1.9" />
    </svg>
  );
}

export function FoodIcon({ type, size = 26 }) {
  if (getVisual()) {
    const stored = foodSvg(type);
    return stored ? <PlanIcon svg={stored} size={size} /> : null;
  }
  if (type === 'before') {
    return (
      <svg width={size} height={size} viewBox="0 0 36 26" fill="none" aria-hidden="true">
        <rect x="2" y="8" width="9" height="9" rx="4.5" fill="#70D2BB" stroke="#F3EBDD" strokeWidth="1.3" />
        <path d="M13.5 12.5H18M16.5 10.5L18.5 12.5L16.5 14.5" stroke="#F6C46F" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M21 12H33C33 16.5 30.3 19.5 27 19.5C23.7 19.5 21 16.5 21 12Z" fill="#F3EBDD" fillOpacity="0.22" stroke="#F3EBDD" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 36 26" fill="none" aria-hidden="true">
      <path d="M3 12H15C15 16.5 12.3 19.5 9 19.5C5.7 19.5 3 16.5 3 12Z" fill="#F3EBDD" fillOpacity="0.85" stroke="#F3EBDD" strokeWidth="1.5" />
      <path d="M17.5 12.5H22M20.5 10.5L22.5 12.5L20.5 14.5" stroke="#70D2BB" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="25" y="8" width="9" height="9" rx="4.5" fill="#F6C46F" stroke="#F3EBDD" strokeWidth="1.3" />
    </svg>
  );
}

export function StatusIcon({ status, size = 20 }) {
  if (status === 'taken') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="#70D2BB" fillOpacity="0.2" stroke="#70D2BB" strokeWidth="1.8" />
        <path d="M8 12.2L10.8 15L16.2 9.4" stroke="#70D2BB" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (status === 'missed') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M10.7 4.6C11.3 3.5 12.8 3.5 13.4 4.6L20.5 17.5C21.1 18.6 20.3 20 19.1 20H5C3.8 20 3 18.6 3.6 17.5L10.7 4.6Z" fill="#F6C46F" fillOpacity="0.18" stroke="#F6C46F" strokeWidth="1.8" />
        <line x1="12" y1="9.5" x2="12" y2="14" stroke="#F6C46F" strokeWidth="2" strokeLinecap="round" />
        <circle cx="12" cy="16.8" r="1.1" fill="#F6C46F" />
      </svg>
    );
  }
  if (status === 'unconfirmed') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#F6C46F" fillOpacity="0.14" stroke="#F6C46F" strokeWidth="1.8" />
        <path d="M12 7.5V12.2L15 14" stroke="#F6C46F" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="#F3EBDD" strokeOpacity="0.45" strokeWidth="1.8" strokeDasharray="3.5 2.5" />
      <path d="M12 8V12L14.8 13.8" stroke="#F3EBDD" strokeOpacity="0.8" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function LockIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9.5" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.5 11V8C8.5 6.1 10.1 4.5 12 4.5C13.9 4.5 15.5 6.1 15.5 8V11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="15.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function PhoneIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5.5 4.8C5.5 4.2 6 3.7 6.6 3.7H9.1C9.6 3.7 10.1 4 10.2 4.5L11 7.3C11.1 7.8 10.9 8.3 10.5 8.6L8.9 9.8C9.9 12 11.7 13.8 14 14.9L15.2 13.3C15.5 12.9 16 12.7 16.5 12.8L19.3 13.6C19.8 13.7 20.1 14.2 20.1 14.7V17.2C20.1 17.8 19.6 18.3 19 18.3C11.5 18.3 5.5 12.3 5.5 4.8Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function LinkIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M10 13.5C11.1 14.6 12.9 14.6 14 13.5L17.5 10C18.6 8.9 18.6 7.1 17.5 6C16.4 4.9 14.6 4.9 13.5 6L11.8 7.7" stroke="#70D2BB" strokeWidth="2" strokeLinecap="round" />
      <path d="M14 10.5C12.9 9.4 11.1 9.4 10 10.5L6.5 14C5.4 15.1 5.4 16.9 6.5 18C7.6 19.1 9.4 19.1 10.5 18L12.2 16.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function LogoutIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M14 5.5H7C5.9 5.5 5 6.4 5 7.5V16.5C5 17.6 5.9 18.5 7 18.5H14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M10.5 12H19.5M19.5 12L16.5 9M19.5 12L16.5 15" stroke="#F6C46F" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
