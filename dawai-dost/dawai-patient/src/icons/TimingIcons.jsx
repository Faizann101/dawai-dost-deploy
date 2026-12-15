import React from 'react';
import { PlanIcon, slotSvg } from '../services/visual';

export function MorningIcon({ size = 40, label, className = '' }) {
  const a11y = label
    ? { role: 'img', 'aria-label': label }
    : { 'aria-hidden': true };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`dd-icon dd-icon-morning ${className}`}
      {...a11y}
    >
      <defs>
        <linearGradient id="dd-morn-sky" x1="8" y1="4" x2="40" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4E53" />
          <stop offset="100%" stopColor="#123437" />
        </linearGradient>
        <linearGradient id="dd-morn-sun" x1="24" y1="12" x2="24" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F6C46F" />
          <stop offset="100%" stopColor="#E99A5A" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="13" fill="url(#dd-morn-sky)" stroke="#70D2BB" strokeOpacity="0.35" strokeWidth="1.5" />
      {/* Rising sun rays inspired by visual reference */}
      <g className="dd-sun-rays" stroke="#F6C46F" strokeWidth="2.4" strokeLinecap="round">
        <line x1="24" y1="8.5" x2="24" y2="12" />
        <line x1="13.5" y1="13" x2="16" y2="15.5" />
        <line x1="34.5" y1="13" x2="32" y2="15.5" />
        <line x1="9" y1="22.5" x2="12.5" y2="22.5" />
        <line x1="39" y1="22.5" x2="35.5" y2="22.5" />
      </g>
      {/* Rising sun hemisphere */}
      <path d="M14.5 29.5C14.5 24.25 18.75 20 24 20C29.25 20 33.5 24.25 33.5 29.5" fill="url(#dd-morn-sun)" />
      {/* Warm cream inner glow arc */}
      <path d="M18.5 28.5C18.5 25.46 20.96 23 24 23C27.04 23 29.5 25.46 29.5 28.5" fill="#F3EBDD" fillOpacity="0.45" />
      {/* Soft mint horizon wave & hills */}
      <path d="M4.5 31.5C10.5 28.5 16.5 31 24 31C31.5 31 37.5 28.5 43.5 31.5V37C43.5 40.59 40.59 43.5 37 43.5H11C7.41 43.5 4.5 40.59 4.5 37V31.5Z" fill="#70D2BB" fillOpacity="0.22" />
      <path d="M7 31.5H41" stroke="#70D2BB" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M13 36.5H35" stroke="#F3EBDD" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function NoonIcon({ size = 40, label, className = '' }) {
  const a11y = label
    ? { role: 'img', 'aria-label': label }
    : { 'aria-hidden': true };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`dd-icon dd-icon-noon ${className}`}
      {...a11y}
    >
      <defs>
        <linearGradient id="dd-noon-bg" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B4D52" />
          <stop offset="100%" stopColor="#123437" />
        </linearGradient>
        <radialGradient id="dd-noon-sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#F3EBDD" />
          <stop offset="55%" stopColor="#F6C46F" />
          <stop offset="100%" stopColor="#E9A84C" />
        </radialGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="13" fill="url(#dd-noon-bg)" stroke="#F6C46F" strokeOpacity="0.4" strokeWidth="1.5" />
      {/* High circular sun */}
      <circle cx="24" cy="22" r="8.5" fill="url(#dd-noon-sun)" />
      {/* Crisp radiating rays matching reference */}
      <g className="dd-sun-spin" stroke="#F6C46F" strokeWidth="2.4" strokeLinecap="round">
        <line x1="24" y1="7.5" x2="24" y2="11" />
        <line x1="24" y1="33" x2="24" y2="36.5" />
        <line x1="9.5" y1="22" x2="13" y2="22" />
        <line x1="35" y1="22" x2="38.5" y2="22" />
        <line x1="13.7" y1="11.7" x2="16.2" y2="14.2" />
        <line x1="31.8" y1="29.8" x2="34.3" y2="32.3" />
        <line x1="34.3" y1="11.7" x2="31.8" y2="14.2" />
        <line x1="16.2" y1="29.8" x2="13.7" y2="32.3" />
      </g>
      {/* Subtle noon baseline highlight */}
      <path d="M14 40H34" stroke="#70D2BB" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function NightIcon({ size = 40, label, className = '' }) {
  const a11y = label
    ? { role: 'img', 'aria-label': label }
    : { 'aria-hidden': true };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`dd-icon dd-icon-night ${className}`}
      {...a11y}
    >
      <defs>
        <linearGradient id="dd-night-bg" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0D2528" />
          <stop offset="100%" stopColor="#123437" />
        </linearGradient>
        <linearGradient id="dd-moon-grad" x1="14" y1="12" x2="34" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F3EBDD" />
          <stop offset="100%" stopColor="#70D2BB" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="13" fill="url(#dd-night-bg)" stroke="#70D2BB" strokeOpacity="0.35" strokeWidth="1.5" />
      {/* Crescent moon */}
      <path
        d="M27.8 12.2C22.4 13.1 18.3 17.8 18.3 23.5C18.3 29.8 23.4 34.9 29.7 34.9C32.2 34.9 34.5 34.1 36.4 32.7C34.2 35.4 30.8 37.1 27 37.1C20.3 37.1 14.9 31.7 14.9 25C14.9 18.6 19.9 13.4 26.2 12.9C26.7 12.6 27.3 12.4 27.8 12.2Z"
        fill="url(#dd-moon-grad)"
        stroke="#F3EBDD"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Subtle twinkling stars */}
      <circle className="dd-star dd-star-1" cx="12.5" cy="14" r="1.7" fill="#F6C46F" />
      <path className="dd-star dd-star-2" d="M35 12.5L35.9 14.6L38 15.5L35.9 16.4L35 18.5L34.1 16.4L32 15.5L34.1 14.6L35 12.5Z" fill="#70D2BB" />
      <circle className="dd-star dd-star-3" cx="37.5" cy="24.5" r="1.3" fill="#F3EBDD" fillOpacity="0.85" />
      <circle className="dd-star dd-star-1" cx="13.5" cy="35.5" r="1.3" fill="#70D2BB" fillOpacity="0.85" />
    </svg>
  );
}

/** Evening: sun half below the horizon, warm sky. */
export function EveningIcon({ size = 40, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`dd-icon dd-icon-evening ${className}`} {...a11y}>
      <defs>
        <linearGradient id="dd-eve-sky" x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5A3A4A" />
          <stop offset="100%" stopColor="#123437" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="13" fill="url(#dd-eve-sky)" stroke="#E99A5A" strokeOpacity="0.45" strokeWidth="1.5" />
      <path d="M13 30C13 23.9 17.9 19 24 19C30.1 19 35 23.9 35 30" fill="#E99A5A" />
      <path d="M7 30H41" stroke="#F6C46F" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M12 35H36" stroke="#F3EBDD" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
      <path d="M17 39.5H31" stroke="#F3EBDD" strokeOpacity="0.3" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function TimingIcon({ slot, size = 40, label, className = '' }) {
  const stored = slotSvg(slot);
  if (stored) return <PlanIcon svg={stored} size={size} label={label} className={className} />;
  if (slot === 'morning') return <MorningIcon size={size} label={label} className={className} />;
  if (slot === 'noon') return <NoonIcon size={size} label={label} className={className} />;
  if (slot === 'evening') return <EveningIcon size={size} label={label} className={className} />;
  return <NightIcon size={size} label={label} className={className} />;
}
