import React from 'react';
import {
  BrandHeartIcon,
  DashboardNavIcon,
  ScheduleNavIcon,
  HistoryNavIcon,
  AlertsNavIcon,
  ProfileNavIcon,
  SettingsNavIcon,
} from '../icons';

const BOTTOM_TABS = [
  { id: 'dashboard', label: 'Home', Icon: DashboardNavIcon },
  { id: 'schedule', label: 'Schedule', Icon: ScheduleNavIcon },
  { id: 'history', label: 'History', Icon: HistoryNavIcon },
  { id: 'alerts', label: 'Alerts', Icon: AlertsNavIcon },
  { id: 'profile', label: 'Patient', Icon: ProfileNavIcon },
];

export function TopHeader({ activeTab, onSelect, patient }) {
  return (
    <header className="cg-topbar cg-glass">
      <div className="cg-topbar-brand">
        <BrandHeartIcon size={34} />
        <div>
          <strong>Dawai Dost</strong>
          <small>{patient.name} · {patient.id}</small>
        </div>
      </div>

      <div className="cg-topbar-actions">
        <button
          type="button"
          className={`cg-icon-btn ${activeTab === 'settings' ? 'is-active' : ''}`}
          onClick={() => onSelect(activeTab === 'settings' ? 'dashboard' : 'settings')}
          aria-label="Settings"
          data-testid="mobile-settings-btn"
        >
          <SettingsNavIcon size={20} />
        </button>
      </div>
    </header>
  );
}

export function BottomNav({ activeTab, onSelect, unreadCount }) {
  return (
    <nav className="cg-bottom-nav" aria-label="Caregiver Navigation">
      <div className="cg-bottom-inner cg-glass">
        {BOTTOM_TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              className={`cg-bottom-btn ${active ? 'is-active' : ''}`}
              onClick={() => onSelect(id)}
              aria-current={active ? 'page' : undefined}
              data-testid={`nav-${id}`}
            >
              <span className="cg-bottom-icon-wrap">
                <Icon size={21} />
                {id === 'alerts' && unreadCount > 0 && (
                  <span className="cg-bottom-badge" data-testid="unread-badge">
                    {unreadCount}
                  </span>
                )}
              </span>
              <small>{label}</small>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
