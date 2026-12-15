import React, { useEffect, useState, useCallback } from 'react';
import {
  authService,
  connectionService,
  patientService,
  adherenceService,
  notificationService,
  loadLocal,
  saveLocal,
  IS_MOCK,
} from './services';
import { AuthConnectScreen } from './components/AuthConnectScreen';
import { TopHeader, BottomNav } from './components/Navigation';
import { DashboardView } from './components/DashboardView';
import { ScheduleView } from './components/ScheduleView';
import { HistoryView } from './components/HistoryView';
import { NotificationsView } from './components/NotificationsView';
import { PatientProfileView } from './components/PatientProfileView';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const [session, setSession] = useState(() => authService.getSession());
  const [connection, setConnection] = useState(null);
  const [patient, setPatient] = useState(null);
  const [medications, setMedications] = useState([]);
  const [permissions, setPermissions] = useState({ canEditPrescription: false, canMarkDoseTaken: false });
  const [summary, setSummary] = useState(null);
  const [doseHistory, setDoseHistory] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [preferences, setPreferences] = useState(() => notificationService.getPreferences());
  const [accessibility, setAccessibility] = useState(() =>
    loadLocal('a11y', { largeText: false, reducedMotion: false })
  );
  const [activeTab, setActiveTab] = useState('dashboard');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    saveLocal('a11y', accessibility);
    document.documentElement.classList.toggle('cg-large-text', Boolean(accessibility.largeText));
    document.documentElement.classList.toggle('cg-reduced-motion', Boolean(accessibility.reducedMotion));
  }, [accessibility]);

  const loadPortalData = useCallback(async ({ quiet = false } = {}) => {
    if (!session) return;
    if (!quiet) setLoading(true);
    setLoadError('');
    try {
      const conn = await connectionService.getConnectionStatus();
      setConnection(conn);

      if (conn.status !== 'connected' || !conn.patientId) {
        setPatient(null);
        setMedications([]);
        setSummary(null);
        setDoseHistory([]);
        setNotifications([]);
        return;
      }

      const [profile, rx, adh, history, notifs] = await Promise.all([
        patientService.getPatientProfile(conn.patientId),
        patientService.getPrescription(conn.patientId),
        adherenceService.getAdherenceSummary(conn.patientId),
        adherenceService.getDoseHistory(conn.patientId),
        notificationService.getNotifications(conn.patientId),
      ]);

      setPatient(profile);
      setMedications(rx.medications);
      setPermissions(rx.permissions);
      setSummary(adh);
      setDoseHistory(history);
      setNotifications(notifs);
    } catch (err) {
      if (!quiet) setLoadError(err.message || 'Unable to load caregiver data.');
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    loadPortalData();
  }, [loadPortalData]);

  // Live mode: pick up new taps from the patient app every 30 s while open.
  useEffect(() => {
    if (IS_MOCK || !session) return;
    const timer = setInterval(() => loadPortalData({ quiet: true }), 30000);
    return () => clearInterval(timer);
  }, [session, loadPortalData]);

  const handleLogin = async (creds) => {
    const newSession = await authService.login(creds);
    setSession(newSession);
  };

  const handlePair = async (inviteCode, extras) => {
    const nextConn = await connectionService.requestPairing(inviteCode, extras);
    setConnection(nextConn);
    await loadPortalData();
  };

  const handleDisconnect = async () => {
    const nextConn = await connectionService.disconnectPatient();
    setConnection(nextConn);
    setPatient(null);
    setActiveTab('dashboard');
  };

  const handleLogout = async () => {
    await authService.logout();
    setSession(null);
    setConnection(null);
    setPatient(null);
    setActiveTab('dashboard');
  };

  const handleSaveProfile = async (updates) => {
    const updatedCaregiver = await authService.updateProfile(updates);
    setSession((prev) => (prev ? { ...prev, caregiver: updatedCaregiver } : prev));
  };

  const handleToggleNotificationRead = async (id, read) => {
    const updated = await notificationService.setReadStatus(id, read);
    setNotifications(updated.filter((n) => n.patientId === patient?.id));
  };

  const handleMarkAllRead = async () => {
    if (!patient) return;
    const updated = await notificationService.markAllRead(patient.id);
    setNotifications(updated.filter((n) => n.patientId === patient.id));
  };

  const handleUpdatePreferences = async (nextPrefs) => {
    const saved = await notificationService.updatePreferences(nextPrefs);
    setPreferences(saved);
  };

  if (!session || (connection && connection.status !== 'connected')) {
    return (
      <AuthConnectScreen
        session={session}
        connection={connection}
        onLogin={handleLogin}
        onPair={handlePair}
        onLogout={handleLogout}
      />
    );
  }

  if (loading && !patient) {
    return (
      <main className="cg-auth-shell" data-testid="loading-screen">
        <div className="cg-glass cg-loading-card">
          <div className="cg-spinner" aria-hidden="true" />
          <strong>Loading…</strong>
        </div>
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="cg-auth-shell" data-testid="error-screen">
        <div className="cg-glass cg-auth-card">
          <h2>Load Error</h2>
          <p className="cg-muted">{loadError}</p>
          <button type="button" className="cg-btn cg-btn-primary" onClick={loadPortalData}>
            Retry
          </button>
        </div>
      </main>
    );
  }

  if (!patient) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="cg-layout">
      <div className="cg-ambient-glow" aria-hidden="true" />
      <main className="cg-shell">
        <TopHeader activeTab={activeTab} onSelect={setActiveTab} patient={patient} />

        {activeTab === 'dashboard' && (
          <DashboardView
            patient={patient}
            connection={connection}
            summary={summary}
            notifications={notifications}
            onNavigate={setActiveTab}
            onMarkNotificationRead={handleToggleNotificationRead}
          />
        )}

        {activeTab === 'schedule' && (
          <ScheduleView medications={medications} permissions={permissions} />
        )}

        {activeTab === 'history' && (
          <HistoryView
            medications={medications}
            doseHistory={doseHistory}
            summary={summary}
          />
        )}

        {activeTab === 'alerts' && (
          <NotificationsView
            notifications={notifications}
            onToggleRead={handleToggleNotificationRead}
            onMarkAllRead={handleMarkAllRead}
          />
        )}

        {activeTab === 'profile' && (
          <PatientProfileView
            patient={patient}
            caregiver={session.caregiver}
            connection={connection}
            medications={medications}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            caregiver={session.caregiver}
            patient={patient}
            connection={connection}
            preferences={preferences}
            accessibility={accessibility}
            onSaveProfile={handleSaveProfile}
            onUpdatePreferences={handleUpdatePreferences}
            onUpdateAccessibility={setAccessibility}
            onDisconnect={handleDisconnect}
            onLogout={handleLogout}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onSelect={setActiveTab} unreadCount={unreadCount} />
    </div>
  );
}
