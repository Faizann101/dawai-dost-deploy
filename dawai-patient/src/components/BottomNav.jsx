import React from 'react';
import { HomeIcon, HistoryIcon, CaregiverIcon, SettingsIcon } from '../icons';

const NAV_TABS = [
  { id: 'home', Icon: HomeIcon },
  { id: 'history', Icon: HistoryIcon },
  { id: 'care', Icon: CaregiverIcon },
  { id: 'settings', Icon: SettingsIcon },
];

export function BottomNav({ tab, onSelect, t }) {
  return (
    <nav className="dd-nav" aria-label={t.home}>
      <div className="dd-nav-inner dd-glass">
        {NAV_TABS.map(({ id, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              className={`dd-nav-btn ${active ? 'is-active' : ''}`}
              onClick={() => onSelect(id)}
              aria-label={t[id]}
              aria-current={active ? 'page' : undefined}
              data-testid={`nav-${id}`}
            >
              <Icon size={26} active={active} />
              <span className="dd-nav-dot" aria-hidden="true" />
              <span className="sr-only">{t[id]}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
