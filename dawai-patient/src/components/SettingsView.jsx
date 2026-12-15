import React from 'react';
import {
  DawaiMascot,
  SettingsIcon,
  AutoVoiceIcon,
  SlowVoiceIcon,
  ReminderIcon,
  DemoModeIcon,
  PhoneIcon,
  QrScanIcon,
  ResetQrIcon,
  LanguageIcon,
} from '../icons';

const TOGGLE_ITEMS = [
  { key: 'auto', Icon: AutoVoiceIcon },
  { key: 'slow', Icon: SlowVoiceIcon },
  { key: 'notify', Icon: ReminderIcon },
  { key: 'demo', Icon: DemoModeIcon },
];

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
];

export function SettingsView({ user, cfg, lang, onUpdateCfg, onResetVerify, t }) {
  const handleToggle = async (key, checked) => {
    if (key === 'notify' && checked && typeof window !== 'undefined' && window.Notification) {
      try {
        await window.Notification.requestPermission();
      } catch {
        // Ignore browser notification permission error
      }
    }
    onUpdateCfg(key, checked);
  };

  return (
    <div className="dd-settings" data-testid="settings-view">
      <div className="dd-section-title-icon">
        <SettingsIcon size={36} active label={t.settings} />
      </div>

      <div className="dd-glass dd-patient-id-card" aria-label={t.mascotLabel}>
        <DawaiMascot size={52} mood="calm" />
      </div>

      <div className="dd-glass dd-lang-card" role="group" aria-label={t.voice} data-testid="setting-lang-card">
        <span className="dd-lang-icon">
          <LanguageIcon size={26} />
        </span>
        <div className="dd-lang-pills">
          {LANGUAGES.map(({ code, label }) => {
            const active = lang === code;
            return (
              <button
                key={code}
                type="button"
                className={`dd-lang-pill ${active ? 'is-active' : ''}`}
                onClick={() => onUpdateCfg('lang', code)}
                aria-pressed={active}
                data-testid={`lang-btn-${code}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="dd-settings-grid">
        {TOGGLE_ITEMS.map(({ key, Icon }) => {
          const active = Boolean(cfg[key]);
          return (
            <label
              key={key}
              className={`dd-glass dd-toggle-card ${active ? 'is-on' : ''}`}
              data-testid={`setting-toggle-${key}`}
            >
              <span className="dd-toggle-icon">
                <Icon size={28} active={active} />
              </span>
              <span className="sr-only">{t[key]}</span>
              <span className="dd-switch">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => handleToggle(key, e.target.checked)}
                  aria-label={t[key]}
                />
                <span className="dd-switch-track" aria-hidden="true">
                  <span className="dd-switch-thumb" />
                </span>
              </span>
            </label>
          );
        })}
      </div>

      <label className="dd-glass dd-phone-card" data-testid="setting-phone-card">
        <span className="dd-phone-icon">
          <PhoneIcon size={26} />
        </span>
        <span className="sr-only">{t.phoneLabel}</span>
        <input
          type="tel"
          inputMode="tel"
          value={cfg.phone}
          placeholder="••••••••••"
          aria-label={t.phoneLabel}
          onChange={(e) => onUpdateCfg('phone', e.target.value.replace(/[^\d+]/g, ''))}
          data-testid="setting-phone-input"
        />
      </label>

      <button
        type="button"
        className="dd-glass dd-reset-qr-btn"
        onClick={onResetVerify}
        aria-label={t.resetQr}
        data-testid="reset-qr-btn"
      >
        <QrScanIcon size={26} />
        <ResetQrIcon size={22} />
      </button>
    </div>
  );
}
