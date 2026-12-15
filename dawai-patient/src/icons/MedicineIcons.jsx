import React from 'react';
import { PlanIcon } from '../services/visual';

/**
 * Amoxicillin 500 mg:
 * Distinct tilted two-tone capsule silhouette + coral-amber palette +
 * diagonal split ring and 3 internal dot granules.
 */
export function AmoxicillinIcon({ size = 48, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`dd-icon dd-med-amoxicillin ${className}`}
      {...a11y}
    >
      <rect x="2.5" y="2.5" width="43" height="43" rx="14" fill="#173D40" stroke="#E99A5A" strokeOpacity="0.5" strokeWidth="1.5" />
      <g transform="rotate(-35 24 24)">
        {/* Lower capsule half (warm amber) */}
        <rect x="16" y="8" width="16" height="32" rx="8" fill="#E99A5A" stroke="#F3EBDD" strokeWidth="1.8" />
        {/* Upper capsule half (soft amber-cream) */}
        <path d="M16 24V16C16 11.58 19.58 8 24 8C28.42 8 32 11.58 32 16V24H16Z" fill="#F6C46F" />
        {/* Crisp divider band */}
        <line x1="16" y1="24" x2="32" y2="24" stroke="#123437" strokeWidth="2.2" />
        {/* Specular highlight on upper cap */}
        <path d="M20 13.5C20 12.1 21.1 11 22.5 11" stroke="#F3EBDD" strokeWidth="2" strokeLinecap="round" />
        {/* 3 internal granule dots in lower half for pattern distinction */}
        <circle cx="21" cy="29.5" r="1.6" fill="#123437" />
        <circle cx="27" cy="29.5" r="1.6" fill="#123437" />
        <circle cx="24" cy="34" r="1.6" fill="#123437" />
      </g>
    </svg>
  );
}

/**
 * Pantoprazole 40 mg:
 * Distinct hexagonal geometric tablet + mint-teal palette +
 * concentric inner hex ring and horizontal score line.
 */
export function PantoprazoleIcon({ size = 48, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`dd-icon dd-med-pantoprazole ${className}`}
      {...a11y}
    >
      <rect x="2.5" y="2.5" width="43" height="43" rx="14" fill="#143A3D" stroke="#70D2BB" strokeOpacity="0.55" strokeWidth="1.5" />
      {/* Outer hexagonal tablet */}
      <path
        d="M24 9L37 16.5V31.5L24 39L11 31.5V16.5L24 9Z"
        fill="#70D2BB"
        stroke="#F3EBDD"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Concentric inner hexagon facet */}
      <path
        d="M24 14.5L32.2 19.25V28.75L24 33.5L15.8 28.75V19.25L24 14.5Z"
        fill="#246A63"
        stroke="#123437"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Crisp horizontal embossed score line */}
      <line x1="13" y1="24" x2="35" y2="24" stroke="#F3EBDD" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Cetirizine 10 mg:
 * Distinct rotated diamond-squircle tablet + soft cream-periwinkle palette +
 * cross (+) score lines with a center pip.
 */
export function CetirizineIcon({ size = 48, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`dd-icon dd-med-cetirizine ${className}`}
      {...a11y}
    >
      <rect x="2.5" y="2.5" width="43" height="43" rx="14" fill="#18383E" stroke="#B6A6F5" strokeOpacity="0.55" strokeWidth="1.5" />
      <g transform="rotate(45 24 24)">
        <rect
          x="12"
          y="12"
          width="24"
          height="24"
          rx="7"
          fill="#B6A6F5"
          stroke="#F3EBDD"
          strokeWidth="1.8"
        />
        {/* Cross score pattern */}
        <line x1="24" y1="14.5" x2="24" y2="33.5" stroke="#123437" strokeWidth="2" strokeLinecap="round" />
        <line x1="14.5" y1="24" x2="33.5" y2="24" stroke="#123437" strokeWidth="2" strokeLinecap="round" />
        {/* Center pip */}
        <circle cx="24" cy="24" r="3" fill="#F3EBDD" stroke="#123437" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

const SHAPE_PATHS = {
  circle: <circle cx="24" cy="24" r="13" />,
  square: <rect x="11.5" y="11.5" width="25" height="25" rx="4" />,
  triangle: <path d="M24 9.5L39 36.5H9L24 9.5Z" strokeLinejoin="round" />,
  diamond: <path d="M24 8.5L39.5 24L24 39.5L8.5 24L24 8.5Z" strokeLinejoin="round" />,
  hexagon: <path d="M24 9L37 16.5V31.5L24 39L11 31.5V16.5L24 9Z" strokeLinejoin="round" />,
  star: <path d="M24 8.5L28.4 18.6L39.3 19.6L31 26.8L33.5 37.5L24 31.9L14.5 37.5L17 26.8L8.7 19.6L19.6 18.6L24 8.5Z" strokeLinejoin="round" />,
  cross: <path d="M19 9.5H29V19H38.5V29H29V38.5H19V29H9.5V19H19V9.5Z" strokeLinejoin="round" />,
  heart: <path d="M24 38C24 38 9.5 29.5 9.5 19.5C9.5 14.5 13.3 11 17.6 11C20.6 11 22.8 12.7 24 15C25.2 12.7 27.4 11 30.4 11C34.7 11 38.5 14.5 38.5 19.5C38.5 29.5 24 38 24 38Z" strokeLinejoin="round" />,
};

/** One medicine = one colour + one shape, exactly as on the pharmacist's sticker (differs in greyscale too). */
export function MedicineToken({ look, size = 48, label, className = '' }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  const shape = SHAPE_PATHS[look?.shape] || SHAPE_PATHS.circle;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`dd-icon dd-med-token ${className}`} {...a11y}>
      <rect x="2.5" y="2.5" width="43" height="43" rx="14" fill="#F3EBDD" stroke={look?.colour || '#70D2BB'} strokeWidth="2.5" />
      {React.cloneElement(shape, { fill: look?.colour || '#70D2BB', stroke: '#123437', strokeWidth: 2 })}
    </svg>
  );
}

export function MedicineIcon({ medId, look, size = 48, label, className = '' }) {
  if (look?.token_svg) {
    return <PlanIcon svg={look.token_svg} size={size} label={label} className={className} />;
  }
  if (look) {
    return <MedicineToken look={look} size={size} label={label} className={className} />;
  }
  if (medId === 'amoxicillin') {
    return <AmoxicillinIcon size={size} label={label} className={className} />;
  }
  if (medId === 'pantoprazole') {
    return <PantoprazoleIcon size={size} label={label} className={className} />;
  }
  return <CetirizineIcon size={size} label={label} className={className} />;
}
