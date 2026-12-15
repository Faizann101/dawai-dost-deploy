import React, { useState } from 'react';
import { BrandHeartIcon, LinkIcon, LockIcon, StatusIcon } from '../icons';
import { MOCK_CAREGIVER, MOCK_PATIENT } from '../data/mockData';
import { IS_MOCK } from '../services';

export function AuthConnectScreen({
  session,
  connection,
  onLogin,
  onPair,
  onLogout,
}) {
  const [identifier, setIdentifier] = useState(MOCK_CAREGIVER.phone);
  const [passcode, setPasscode] = useState('');
  const [inviteCode, setInviteCode] = useState(IS_MOCK ? MOCK_PATIENT.inviteCode : '');
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onLogin({ identifier, passcode });
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePairSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onPair(inviteCode, { patientName, patientPhone });
    } catch (err) {
      setError(err.message || 'Connection failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!session) {
    return (
      <main className="cg-auth-shell" data-testid="caregiver-login-screen">
        <div className="cg-glass cg-auth-card">
          <div className="cg-auth-brand">
            <BrandHeartIcon size={40} />
            <div>
              <h1>Dawai Dost</h1>
              <p className="cg-muted">Caregiver</p>
            </div>
          </div>

          <div className="cg-demo-hint" role="note">
            <LockIcon size={15} />
            <span>
              Demo passkey: <strong>{MOCK_CAREGIVER.demoCode}</strong>
            </span>
          </div>

          <form onSubmit={handleLoginSubmit} className="cg-form">
            <label className="cg-field">
              <span>Phone or email</span>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="+91 98765 43210"
                autoComplete="username"
                data-testid="login-identifier-input"
              />
            </label>

            <label className="cg-field">
              <span>Passkey</span>
              <input
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="CARE2026"
                autoComplete="current-password"
                data-testid="login-passcode-input"
              />
            </label>

            {error && (
              <div className="cg-error-box" role="alert" data-testid="auth-error">
                <StatusIcon status="missed" size={18} />
                <span>{error}</span>
              </div>
            )}

            <div className="cg-auth-actions">
              <button
                type="submit"
                className="cg-btn cg-btn-primary"
                disabled={busy}
                data-testid="login-submit-btn"
              >
                {busy ? 'Signing in…' : 'Sign In'}
              </button>
              <button
                type="button"
                className="cg-btn cg-btn-ghost"
                disabled={busy}
                onClick={() => {
                  setIdentifier(MOCK_CAREGIVER.phone);
                  setPasscode(MOCK_CAREGIVER.demoCode);
                  setError('');
                }}
                data-testid="login-fill-demo-btn"
              >
                Use Demo Key
              </button>
            </div>
          </form>
        </div>
      </main>
    );
  }

  const isPending = connection?.status === 'pending';

  return (
    <main className="cg-auth-shell" data-testid="caregiver-connect-screen">
      <div className="cg-glass cg-auth-card">
        <div className="cg-auth-brand">
          <LinkIcon size={32} />
          <div>
            <h1>{isPending ? 'Pending Approval' : 'Link Patient'}</h1>
            <p className="cg-muted">{session.caregiver.name}</p>
          </div>
        </div>

        <div className="cg-empty-box" data-testid="connection-empty-state">
          <StatusIcon status={isPending ? 'unconfirmed' : 'pending'} size={22} />
          <div>
            <strong>{isPending ? 'Waiting for confirmation' : 'No patient linked'}</strong>
            <p className="cg-muted">
              {IS_MOCK
                ? `Demo code: ${MOCK_PATIENT.inviteCode}`
                : 'Open the patient app, tap the caregiver tab and share the invite. Enter the DD- code here.'}
            </p>
          </div>
        </div>

        <form onSubmit={handlePairSubmit} className="cg-form">
          <label className="cg-field">
            <span>Invite code</span>
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder={IS_MOCK ? 'DD-MEENA-01' : 'DD-XXXXXX'}
              autoCapitalize="characters"
              data-testid="pair-code-input"
            />
          </label>

          {!IS_MOCK && (
            <>
              <label className="cg-field">
                <span>Patient's name (optional, stays on this phone)</span>
                <input type="text" value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="e.g. Amma" />
              </label>
              <label className="cg-field">
                <span>Patient's phone (optional, stays on this phone)</span>
                <input type="tel" value={patientPhone} onChange={(e) => setPatientPhone(e.target.value)} />
              </label>
            </>
          )}

          {error && (
            <div className="cg-error-box" role="alert" data-testid="pair-error">
              <StatusIcon status="missed" size={18} />
              <span>{error}</span>
            </div>
          )}

          <div className="cg-auth-actions">
            <button
              type="submit"
              className="cg-btn cg-btn-primary"
              disabled={busy}
              data-testid="pair-submit-btn"
            >
              {busy ? 'Linking…' : 'Connect'}
            </button>
            <button
              type="button"
              className="cg-btn cg-btn-ghost"
              onClick={onLogout}
              data-testid="connect-logout-btn"
            >
              Sign Out
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
