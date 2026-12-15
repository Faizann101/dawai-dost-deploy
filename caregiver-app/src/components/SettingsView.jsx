import React, { useState } from 'react';
import { LogoutIcon, LinkIcon } from '../icons';
import { StatusPill } from './StatusPill';

export function SettingsView({
  caregiver,
  patient,
  connection,
  preferences,
  accessibility,
  onSaveProfile,
  onUpdatePreferences,
  onUpdateAccessibility,
  onDisconnect,
  onLogout,
}) {
  const [name, setName] = useState(caregiver.name);
  const [relationship, setRelationship] = useState(caregiver.relationship);
  const [phone, setPhone] = useState(caregiver.phone);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedFlag(false);
    try {
      await onSaveProfile({ name: name.trim() || caregiver.name, relationship, phone });
      setSavedFlag(true);
    } finally {
      setSaving(false);
    }
  };

  const prefItems = [
    { key: 'missedDoseAlerts', title: 'Missed-dose alerts' },
    { key: 'upcomingDoseReminders', title: 'Upcoming reminders' },
    { key: 'patientActivityUpdates', title: 'Patient confirmations' },
    { key: 'quietHours', title: 'Quiet hours (22:30–06:30)' },
  ];

  return (
    <div className="cg-page" data-testid="settings-view">
      <div className="cg-page-head">
        <h2>Settings</h2>
      </div>

      {/* Caregiver Profile */}
      <section className="cg-glass cg-card">
        <h3>Profile</h3>
        <form onSubmit={handleProfileSave} className="cg-form">
          <label className="cg-field">
            <span>Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="settings-name-input"
            />
          </label>

          <label className="cg-field">
            <span>Relationship</span>
            <input
              type="text"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              data-testid="settings-rel-input"
            />
          </label>

          <label className="cg-field">
            <span>Phone</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              data-testid="settings-phone-input"
            />
          </label>

          <div className="cg-row-gap">
            <button
              type="submit"
              className="cg-btn cg-btn-primary"
              disabled={saving}
              data-testid="settings-save-profile-btn"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
            {savedFlag && (
              <span className="cg-saved-msg" role="status" data-testid="settings-saved-msg">
                Saved
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Alerts */}
      <section className="cg-glass cg-card">
        <h3>Notifications</h3>
        <div className="cg-toggle-list">
          {prefItems.map((item) => (
            <label key={item.key} className="cg-toggle-row">
              <span>{item.title}</span>
              <input
                type="checkbox"
                checked={Boolean(preferences[item.key])}
                onChange={(e) =>
                  onUpdatePreferences({ ...preferences, [item.key]: e.target.checked })
                }
                data-testid={`pref-toggle-${item.key}`}
              />
            </label>
          ))}
        </div>
      </section>

      {/* Connected Patient */}
      <section className="cg-glass cg-card">
        <div className="cg-row-between">
          <div className="cg-row-gap">
            <LinkIcon size={18} />
            <h3>{patient.name} ({patient.id})</h3>
          </div>
          <StatusPill status={connection?.status || 'connected'} />
        </div>

        <button
          type="button"
          className="cg-btn cg-btn-amber"
          onClick={onDisconnect}
          data-testid="disconnect-patient-btn"
        >
          Disconnect Patient
        </button>
      </section>

      {/* Accessibility */}
      <section className="cg-glass cg-card">
        <h3>Accessibility</h3>
        <div className="cg-toggle-list">
          <label className="cg-toggle-row">
            <span>Larger text</span>
            <input
              type="checkbox"
              checked={Boolean(accessibility.largeText)}
              onChange={(e) =>
                onUpdateAccessibility({ ...accessibility, largeText: e.target.checked })
              }
              data-testid="a11y-large-text-toggle"
            />
          </label>

          <label className="cg-toggle-row">
            <span>Reduced motion</span>
            <input
              type="checkbox"
              checked={Boolean(accessibility.reducedMotion)}
              onChange={(e) =>
                onUpdateAccessibility({ ...accessibility, reducedMotion: e.target.checked })
              }
              data-testid="a11y-reduced-motion-toggle"
            />
          </label>
        </div>
      </section>

      <button
        type="button"
        className="cg-btn cg-btn-danger"
        onClick={onLogout}
        data-testid="logout-btn"
      >
        <LogoutIcon size={18} />
        <span>Sign Out</span>
      </button>
    </div>
  );
}
