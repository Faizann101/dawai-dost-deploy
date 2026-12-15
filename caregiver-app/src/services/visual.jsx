// The icon set stored in the approved plan (same file as dawai-patient/src/services/visual.jsx).
// When a plan is loaded every icon component draws these stored SVGs, so the patient sees exactly
// what the pharmacist approved. In mock mode (no plan) the components draw their own art, which is
// the same art: backend/visual/icon_set.json is exported from these components (tools/export-icons.jsx).
import React from 'react';

let current = null;

export function setVisual(visual) {
  current = visual || null;
}

export function getVisual() {
  return current;
}

const SLOT_KEY = { morning: 'morning', noon: 'afternoon', afternoon: 'afternoon', evening: 'evening', night: 'night' };
const FOOD_KEY = { before: 'before_food', after: 'after_food', with: 'with_food' };

export function slotSvg(slot) {
  return current?.slots?.[SLOT_KEY[slot]] || null;
}

export function foodSvg(food) {
  return current?.food?.[FOOD_KEY[food] || food] || null;
}

/** Draws one stored SVG. <img> + data URI: the SVG can never run script, and sizes like any icon. */
export function PlanIcon({ svg, size = 40, label, className = '', style }) {
  if (!svg) return null;
  const a11y = label ? { role: 'img', 'aria-label': label, alt: label } : { 'aria-hidden': true, alt: '' };
  return (
    <img
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
      width={size}
      height={size}
      className={`cg-icon cg-plan-icon ${className}`}
      style={{ display: 'inline-block', flex: 'none', ...style }}
      draggable={false}
      {...a11y}
    />
  );
}
