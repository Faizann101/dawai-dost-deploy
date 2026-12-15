import React from 'react';

/**
 * Friendly Dawai Dost Mascot:
 * Rounded pill companion with mint cap, warm cream face, amber heart badge,
 * and subtle calm/happy/speaking mood animations.
 */
export function DawaiMascot({ size = 64, mood = 'calm', label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  const isHappy = mood === 'happy';
  const isSpeaking = mood === 'speaking';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 72 72"
      fill="none"
      className={`dd-mascot dd-mascot-${mood} ${className}`}
      {...a11y}
    >
      <defs>
        <linearGradient id="dd-mascot-aura" x1="12" y1="8" x2="60" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#70D2BB" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#F6C46F" stopOpacity="0.14" />
        </linearGradient>
        <linearGradient id="dd-mascot-cap" x1="18" y1="12" x2="54" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#70D2BB" />
          <stop offset="100%" stopColor="#46AE97" />
        </linearGradient>
      </defs>

      {/* Soft aura ring */}
      <circle cx="36" cy="36" r="32" fill="url(#dd-mascot-aura)" stroke="#70D2BB" strokeOpacity="0.35" strokeWidth="1.5" />

      {/* Celebratory sparkles when all doses done */}
      {isHappy && (
        <g className="dd-mascot-sparkles">
          <path d="M12 16L13.2 18.8L16 20L13.2 21.2L12 24L10.8 21.2L8 20L10.8 18.8L12 16Z" fill="#F6C46F" />
          <path d="M60 15L61 17.2L63.2 18.2L61 19.2L60 21.4L59 19.2L56.8 18.2L59 17.2L60 15Z" fill="#70D2BB" />
        </g>
      )}

      {/* Capsule buddy body */}
      <rect x="20" y="13" width="32" height="46" rx="16" fill="#F3EBDD" stroke="#123437" strokeWidth="2.4" />
      {/* Mint upper cap */}
      <path d="M20 32V29C20 20.16 27.16 13 36 13C44.84 13 52 20.16 52 29V32H20Z" fill="url(#dd-mascot-cap)" />
      {/* Subtle cap highlight */}
      <path d="M26 22C26.8 19.2 29 17.3 32 16.8" stroke="#F3EBDD" strokeOpacity="0.7" strokeWidth="2.2" strokeLinecap="round" />

      {/* Face divider */}
      <line x1="20" y1="32" x2="52" y2="32" stroke="#123437" strokeWidth="2" />

      {/* Friendly eyes */}
      {isHappy ? (
        <>
          <path d="M27.5 39.5C28.3 37.8 30.7 37.8 31.5 39.5" stroke="#123437" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M40.5 39.5C41.3 37.8 43.7 37.8 44.5 39.5" stroke="#123437" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : (
        <g className="dd-mascot-eyes">
          <circle cx="29.5" cy="39" r="2.2" fill="#123437" />
          <circle cx="42.5" cy="39" r="2.2" fill="#123437" />
          <circle cx="30.2" cy="38.2" r="0.7" fill="#F3EBDD" />
          <circle cx="43.2" cy="38.2" r="0.7" fill="#F3EBDD" />
        </g>
      )}

      {/* Warm cheeks */}
      <circle cx="25.5" cy="42.5" r="2.2" fill="#F6C46F" fillOpacity="0.65" />
      <circle cx="46.5" cy="42.5" r="2.2" fill="#F6C46F" fillOpacity="0.65" />

      {/* Mouth */}
      {isSpeaking ? (
        <ellipse cx="36" cy="45" rx="3" ry="2.2" fill="#123437" />
      ) : (
        <path d="M31.5 44C32.8 46.2 39.2 46.2 40.5 44" stroke="#123437" strokeWidth="2.2" strokeLinecap="round" />
      )}

      {/* Soft amber heart crest on cap */}
      <path
        d="M36 27.2C36 27.2 31.5 24.4 31.5 21.8C31.5 20.4 32.6 19.4 33.9 19.4C34.8 19.4 35.5 19.9 36 20.6C36.5 19.9 37.2 19.4 38.1 19.4C39.4 19.4 40.5 20.4 40.5 21.8C40.5 24.4 36 27.2 36 27.2Z"
        fill="#F6C46F"
        stroke="#123437"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
