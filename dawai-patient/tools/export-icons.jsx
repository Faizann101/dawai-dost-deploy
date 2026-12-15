// Renders the patient app's icon components to plain SVG and writes backend/visual/icon_set.json.
// That file is the ONE icon set: the backend copies it into every approved plan, and the pharmacist,
// patient and caregiver apps all draw from it. Re-run after changing an icon in src/icons:
//   cd dawai-patient && npm run export-icons
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync, readFileSync } from 'node:fs';
import { TimingIcon } from '../src/icons/TimingIcons';
import { MedicineToken } from '../src/icons/MedicineIcons';
import {
  BeforeFoodIcon, AfterFoodIcon, WithFoodIcon, WhenNeededIcon, OneTabletIcon, MultiTabletsIcon,
} from '../src/icons/ActionIcons';

const OUT = new URL('../../backend/visual/icon_set.json', import.meta.url);
const LOOKS = JSON.parse(readFileSync(new URL('../../backend/visual/looks.json', import.meta.url), 'utf8'));

// Icons drawn for the app's dark cards get the same dark tile as the timing icons, so they read on any page.
function Tile({ children, viewBox, inner = [8, 8, 32, 32] }) {
  const [x, y, w, h] = inner;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
      <rect x="3" y="3" width="42" height="42" rx="13" fill="#123437" stroke="#70D2BB" strokeOpacity="0.35" strokeWidth="1.5" />
      <svg x={x} y={y} width={w} height={h} viewBox={viewBox}>{children}</svg>
    </svg>
  );
}

// Pull the inner markup of an icon component (drop its own <svg> wrapper).
const inner = (el) => renderToStaticMarkup(el).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const raw = (html) => <g dangerouslySetInnerHTML={{ __html: html }} />;
const svg = (el) => {
  let s = renderToStaticMarkup(el);
  if (!s.includes('xmlns=')) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  return s.replace(/ class="[^"]*"/g, '').replace(/ aria-hidden="true"/g, '');
};

const food = (Icon) => svg(<Tile viewBox="0 0 44 32" inner={[4, 8, 40, 32]}>{raw(inner(<Icon size={44} />))}</Tile>);
const tablet = (Icon) => svg(<Tile viewBox="0 0 32 32">{raw(inner(<Icon size={32} />))}</Tile>);

const set = {
  source: 'dawai-patient/src/icons (exported by dawai-patient/tools/export-icons.jsx)',
  version: 1,
  slots: {
    morning: svg(<TimingIcon slot="morning" size={48} />),
    afternoon: svg(<TimingIcon slot="noon" size={48} />),
    evening: svg(<TimingIcon slot="evening" size={48} />),
    night: svg(<TimingIcon slot="night" size={48} />),
  },
  food: {
    before_food: food(BeforeFoodIcon),
    after_food: food(AfterFoodIcon),
    with_food: food(WithFoodIcon),
  },
  as_needed: svg(<WhenNeededIcon size={48} />),
  quantity: { one: tablet(OneTabletIcon), many: tablet(MultiTabletsIcon) },
  tokens: Object.fromEntries(
    LOOKS.map((look) => [`${look.shape}:${look.colour}`, svg(<MedicineToken look={look} size={48} />)])
  ),
};
writeFileSync(OUT, JSON.stringify(set, null, 1) + '\n');
console.log('wrote', OUT.pathname, Object.keys(set.tokens).length, 'tokens');
