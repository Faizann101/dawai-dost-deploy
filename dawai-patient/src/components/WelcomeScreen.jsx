import React from 'react';
import { DawaiMascot, QrScanIcon, MissedDoseIcon, ResetQrIcon } from '../icons';

export function WelcomeScreen({ scanState, onVerify, t }) {
  const isBusy = scanState === 'busy';
  const isFail = scanState === 'fail';

  const buttonLabel = isBusy ? t.verifying : isFail ? t.retry : t.scan;

  return (
    <main className="dd-shell dd-welcome">
      <div className="dd-glass dd-welcome-card">
        <div className="dd-mascot-stage">
          <DawaiMascot size={112} mood={isFail ? 'calm' : 'happy'} label={t.mascotLabel} />
        </div>

        <div className="dd-brand-emblem" aria-hidden="true">
          <span className="dd-emblem-dot mint" />
          <span className="dd-emblem-line" />
          <span className="dd-emblem-dot amber" />
        </div>

        <button
          type="button"
          className={`dd-qr-btn ${isBusy ? 'is-busy' : ''} ${isFail ? 'is-fail' : ''}`}
          disabled={isBusy}
          onClick={onVerify}
          aria-label={buttonLabel}
          data-testid="qr-verify-btn"
        >
          <span className="dd-qr-ring" aria-hidden="true" />
          <QrScanIcon size={58} scanning={isBusy} retry={isFail} />
          <span className="sr-only">{buttonLabel}</span>
          {isFail && (
            <span className="dd-qr-retry-badge" aria-hidden="true">
              <ResetQrIcon size={20} />
            </span>
          )}
        </button>

        {isFail && (
          <div className="dd-alert-chip" role="alert" data-testid="qr-fail-alert">
            <MissedDoseIcon size={26} />
            <span className="sr-only">{t.fail}</span>
          </div>
        )}
      </div>
    </main>
  );
}
