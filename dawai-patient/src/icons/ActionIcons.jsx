import React from 'react';
import { PlanIcon, foodSvg, getVisual } from '../services/visual';

export function OneTabletIcon({ size = 28, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <circle cx="16" cy="16" r="9.5" fill="#F3EBDD" fillOpacity="0.16" stroke="#F3EBDD" strokeWidth="2" />
      <line x1="11" y1="16" x2="21" y2="16" stroke="#70D2BB" strokeWidth="2" strokeLinecap="round" />
      <circle cx="24.5" cy="7.5" r="3.5" fill="#70D2BB" />
      <path d="M24.5 5.8V9.2" stroke="#123437" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function MultiTabletsIcon({ size = 28, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <circle cx="12" cy="18" r="7" fill="#F3EBDD" fillOpacity="0.14" stroke="#F3EBDD" strokeWidth="1.9" />
      <circle cx="20.5" cy="13.5" r="7" fill="#123437" stroke="#70D2BB" strokeWidth="1.9" />
      <line x1="16.5" y1="13.5" x2="24.5" y2="13.5" stroke="#F6C46F" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="25.5" cy="24" r="2.2" fill="#70D2BB" />
      <circle cx="19.5" cy="24" r="2.2" fill="#70D2BB" />
    </svg>
  );
}

export function TabletQuantityIcon({ qty = 1, size = 28, label, className = '' }) {
  const q = getVisual()?.quantity;
  if (q) return <PlanIcon svg={qty > 1 ? q.many : q.one} size={size} label={label} className={className} />;
  return qty > 1
    ? <MultiTabletsIcon size={size} label={label} className={className} />
    : <OneTabletIcon size={size} label={label} className={className} />;
}

/**
 * Before Food pictogram:
 * Pill on the LEFT -> directional chevron -> Meal bowl on the RIGHT.
 */
export function BeforeFoodIcon({ size = 34, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 44 32" fill="none" className={`dd-icon dd-food-before ${className}`} {...a11y}>
      {/* Pill first (left) */}
      <rect x="2.5" y="10.5" width="11" height="11" rx="5.5" fill="#70D2BB" stroke="#F3EBDD" strokeWidth="1.5" />
      <line x1="5.5" y1="16" x2="10.5" y2="16" stroke="#123437" strokeWidth="1.6" strokeLinecap="round" />
      {/* Arrow */}
      <path d="M16 16H21.5M19.5 13.5L22 16L19.5 18.5" stroke="#F6C46F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Bowl / meal second (right) */}
      <path d="M25.5 15.5H40.5C40.5 21.2 37.2 25 33 25C28.8 25 25.5 21.2 25.5 15.5Z" fill="#F3EBDD" fillOpacity="0.22" stroke="#F3EBDD" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M29.5 11.5C29.5 9.8 31 9.8 31 8" stroke="#F6C46F" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M35 11.5C35 9.8 36.5 9.8 36.5 8" stroke="#F6C46F" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * After Food pictogram:
 * Meal bowl on the LEFT -> directional chevron -> Pill on the RIGHT.
 */
export function AfterFoodIcon({ size = 34, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 44 32" fill="none" className={`dd-icon dd-food-after ${className}`} {...a11y}>
      {/* Bowl / meal first (left) */}
      <path d="M3.5 15.5H18.5C18.5 21.2 15.2 25 11 25C6.8 25 3.5 21.2 3.5 15.5Z" fill="#F3EBDD" fillOpacity="0.88" stroke="#F3EBDD" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M7.5 11.5C7.5 9.8 9 9.8 9 8" stroke="#F6C46F" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M13 11.5C13 9.8 14.5 9.8 14.5 8" stroke="#F6C46F" strokeWidth="1.6" strokeLinecap="round" />
      {/* Arrow */}
      <path d="M21 16H26.5M24.5 13.5L27 16L24.5 18.5" stroke="#70D2BB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Pill second (right) */}
      <rect x="30" y="10.5" width="11" height="11" rx="5.5" fill="#F6C46F" stroke="#F3EBDD" strokeWidth="1.5" />
      <line x1="33" y1="16" x2="38" y2="16" stroke="#123437" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** With food: the pill sits inside the meal bowl. */
export function WithFoodIcon({ size = 34, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 44 32" fill="none" className={`dd-icon dd-food-with ${className}`} {...a11y}>
      <path d="M8 13.5H36C36 22 30.5 27.5 22 27.5C13.5 27.5 8 22 8 13.5Z" fill="#F3EBDD" fillOpacity="0.22" stroke="#F3EBDD" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="16.5" y="14.5" width="11" height="7" rx="3.5" fill="#70D2BB" stroke="#123437" strokeWidth="1.4" />
      <path d="M15 9.5C15 7.8 16.5 7.8 16.5 6" stroke="#F6C46F" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M27.5 9.5C27.5 7.8 29 7.8 29 6" stroke="#F6C46F" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** "Only when needed": the pill inside a dashed ring. */
export function WhenNeededIcon({ size = 34, label, className = '' }) {
  const stored = getVisual()?.as_needed;
  if (stored) return <PlanIcon svg={stored} size={size} label={label} className={className} />;
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <rect x="3" y="3" width="42" height="42" rx="13" fill="#123437" stroke="#F6C46F" strokeOpacity="0.45" strokeWidth="1.5" />
      <circle cx="24" cy="24" r="14" stroke="#F3EBDD" strokeWidth="2" strokeDasharray="4 3.2" />
      <rect x="16" y="20" width="16" height="8" rx="4" fill="#E99A5A" stroke="#F3EBDD" strokeWidth="1.5" />
    </svg>
  );
}

/** before | after | with -> its pictogram; any time -> nothing to show. */
export function FoodInstructionIcon({ food, size = 34, label, className = '' }) {
  const stored = getVisual() && foodSvg(food);
  if (stored) return <PlanIcon svg={stored} size={size} label={label} className={className} />;
  if (getVisual()) return null; // plan loaded and no food icon for this medicine ("any time")
  if (food === 'before') return <BeforeFoodIcon size={size} label={label} className={className} />;
  if (food === 'after') return <AfterFoodIcon size={size} label={label} className={className} />;
  if (food === 'with') return <WithFoodIcon size={size} label={label} className={className} />;
  return null;
}

export function PlayVoiceIcon({ size = 22, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <path
        d="M8.5 6.8C8.5 5.8 9.6 5.2 10.4 5.7L21.2 12.9C22 13.4 22 14.6 21.2 15.1L10.4 22.3C9.6 22.8 8.5 22.2 8.5 21.2V6.8Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PauseVoiceIcon({ size = 22, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <rect x="7.5" y="6.5" width="4.5" height="15" rx="2.2" fill="currentColor" />
      <rect x="16" y="6.5" width="4.5" height="15" rx="2.2" fill="currentColor" />
    </svg>
  );
}

export function ReplayVoiceIcon({ size = 22, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <path
        d="M8.2 10.2C9.6 7.4 12.6 5.6 16 5.8C20.5 6.1 24 9.9 23.8 14.4C23.6 18.9 19.8 22.4 15.3 22.2C11.4 22 8.2 19.2 7.5 15.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M6.8 6.4L7.4 11.2L12.1 10.3"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="15.5" cy="14" r="2.2" fill="currentColor" />
    </svg>
  );
}

/**
 * Slow speech symbol:
 * Stylized minimalist turtle-shell / calm spiral + gentle sound wave (no text).
 */
export function SlowVoiceIcon({ size = 22, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      {/* Turtle shell dome */}
      <path
        d="M5 18.5C5 13 9.2 9 14.5 9C19.8 9 23.5 13 23.5 18.5H5Z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Gentle spiral / shell segment */}
      <path
        d="M11.5 16C11.5 14 13 12.6 14.8 12.6C16.6 12.6 17.8 14 17.8 15.6C17.8 16.9 16.7 17.8 15.5 17.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Turtle head & feet */}
      <circle cx="24.5" cy="16.2" r="2" fill="currentColor" />
      <line x1="8" y1="21.5" x2="10.5" y2="21.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <line x1="17.5" y1="21.5" x2="20" y2="21.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      {/* Soft slow wave above */}
      <path d="M10.5 5.2C12.8 4.2 15.8 4.2 18.1 5.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function AudioWaveIcon({ active = false, paused = false, size = 22, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      className={`dd-icon dd-wave ${active ? 'is-playing' : ''} ${paused ? 'is-paused' : ''} ${className}`}
      {...a11y}
    >
      <rect className="dd-bar b1" x="4" y="10" width="3" height="8" rx="1.5" fill="currentColor" />
      <rect className="dd-bar b2" x="10" y="5" width="3" height="18" rx="1.5" fill="currentColor" />
      <rect className="dd-bar b3" x="16" y="8" width="3" height="12" rx="1.5" fill="currentColor" />
      <rect className="dd-bar b4" x="22" y="11" width="3" height="6" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export function QrScanIcon({ size = 44, scanning = false, retry = false, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`dd-icon ${scanning ? 'dd-qr-scanning' : ''} ${className}`}
      {...a11y}
    >
      {/* Corner brackets */}
      <path d="M8 16V11C8 9.3 9.3 8 11 8H16" stroke={retry ? '#F6C46F' : '#70D2BB'} strokeWidth="2.8" strokeLinecap="round" />
      <path d="M32 8H37C38.7 8 40 9.3 40 11V16" stroke={retry ? '#F6C46F' : '#70D2BB'} strokeWidth="2.8" strokeLinecap="round" />
      <path d="M40 32V37C40 38.7 38.7 40 37 40H32" stroke={retry ? '#F6C46F' : '#70D2BB'} strokeWidth="2.8" strokeLinecap="round" />
      <path d="M16 40H11C9.3 40 8 38.7 8 37V32" stroke={retry ? '#F6C46F' : '#70D2BB'} strokeWidth="2.8" strokeLinecap="round" />
      {/* QR matrix squares */}
      <rect x="14" y="14" width="7" height="7" rx="1.8" stroke="#F3EBDD" strokeWidth="2" />
      <rect x="27" y="14" width="7" height="7" rx="1.8" stroke="#F3EBDD" strokeWidth="2" />
      <rect x="14" y="27" width="7" height="7" rx="1.8" stroke="#F3EBDD" strokeWidth="2" />
      <rect x="27" y="27" width="3" height="3" rx="0.8" fill="#F3EBDD" />
      <rect x="31" y="31" width="3" height="3" rx="0.8" fill="#F3EBDD" />
      <rect x="27" y="32" width="2.5" height="2.5" rx="0.7" fill="#70D2BB" />
      {/* Scan beam */}
      <line className="dd-qr-beam" x1="11" y1="24" x2="37" y2="24" stroke={retry ? '#F6C46F' : '#70D2BB'} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function PhoneIcon({ size = 24, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <path
        d="M6.4 5.5C6.4 4.8 7 4.2 7.7 4.2H10.5C11.1 4.2 11.6 4.6 11.8 5.2L12.7 8.4C12.8 8.9 12.6 9.5 12.2 9.8L10.3 11.2C11.4 13.7 13.4 15.8 16 17L17.4 15.1C17.8 14.6 18.3 14.4 18.9 14.6L22.1 15.5C22.7 15.7 23.1 16.2 23.1 16.8V19.6C23.1 20.3 22.5 20.9 21.8 20.9C13.3 20.9 6.4 14 6.4 5.5Z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CloseIcon({ size = 22, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <path d="M7 7L17 17M17 7L7 17" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function TimeLockIcon({ size = 22, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <rect x="6" y="12.5" width="16" height="11" rx="3.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="2" />
      <path d="M9.5 12.5V9.5C9.5 7 11.5 5 14 5C16.5 5 18.5 7 18.5 9.5V12.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="14" cy="18" r="1.8" fill="currentColor" />
    </svg>
  );
}

/** Share: three linked nodes. */
export function ShareIcon({ size = 24, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`dd-icon ${className}`} {...a11y}>
      <path d="M8.2 10.8L15.8 6.7M8.2 13.2L15.8 17.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="6" cy="12" r="2.8" fill="currentColor" />
      <circle cx="18" cy="5.5" r="2.8" fill="currentColor" />
      <circle cx="18" cy="18.5" r="2.8" fill="currentColor" />
    </svg>
  );
}
