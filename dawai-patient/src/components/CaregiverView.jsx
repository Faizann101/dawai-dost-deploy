import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CaregiverIcon,
  PhoneIcon,
  SettingsIcon,
  TakenTickIcon,
  CloseIcon,
  ShareIcon,
} from '../icons';

/** Caregiver invite as a QR (no visible text) + a share button that hands the code to WhatsApp/SMS. */
function CaregiverInvite({ invite, t }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!invite?.url) return;
    let live = true;
    QRCode.toDataURL(invite.url, { errorCorrectionLevel: 'M', margin: 1, width: 220 })
      .then((u) => live && setSrc(u))
      .catch(() => live && setSrc(''));
    return () => {
      live = false;
    };
  }, [invite?.url]);
  if (!invite) return null;

  const share = async () => {
    const text = `Dawai Dost caregiver code: ${invite.code}\n${invite.url}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else await navigator.clipboard?.writeText(text);
    } catch {
      // Share sheet closed
    }
  };

  return (
    <div className="dd-glass dd-care-card" aria-label={t.invite} data-testid="care-invite">
      {src && <img src={src} alt="" aria-hidden="true" style={{ width: 180, height: 180, borderRadius: 12, background: '#fff' }} />}
      <button type="button" className="dd-glass-cta dd-cta-mint" onClick={share} aria-label={t.share} data-testid="care-share-btn">
        <CaregiverIcon size={28} active />
        <ShareIcon size={24} />
      </button>
    </div>
  );
}

export function CaregiverView({ phone, invite, onGoSettings, t }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="dd-care" data-testid="caregiver-view">
      <div className="dd-section-title-icon">
        <CaregiverIcon size={40} active label={t.care} />
      </div>

      <div className="dd-glass dd-care-card">
        <div className="dd-care-avatar" aria-hidden="true">
          <CaregiverIcon size={64} active />
        </div>
        {phone && (
          <div className="dd-care-digits" aria-label={`${t.phoneLabel}: ${phone}`}>
            <PhoneIcon size={18} />
            <TakenTickIcon size={18} animate={false} />
          </div>
        )}
      </div>

      <CaregiverInvite invite={invite} t={t} />

      {!phone ? (
        <button
          type="button"
          className="dd-glass-cta dd-cta-amber"
          onClick={onGoSettings}
          aria-label={t.nonum}
          data-testid="care-add-num-btn"
        >
          <SettingsIcon size={28} active />
          <PhoneIcon size={28} />
        </button>
      ) : confirming ? (
        <div className="dd-confirm-pair">
          <a
            className="dd-glass-cta dd-cta-mint"
            href={`tel:${phone}`}
            onClick={() => setConfirming(false)}
            aria-label={t.confirm}
            data-testid="care-confirm-call-btn"
          >
            <PhoneIcon size={28} />
            <TakenTickIcon size={28} animate={false} />
          </a>
          <button
            type="button"
            className="dd-glass-cta dd-cta-neutral"
            onClick={() => setConfirming(false)}
            aria-label={t.cancel}
            data-testid="care-cancel-call-btn"
          >
            <CloseIcon size={26} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="dd-glass-cta dd-cta-amber"
          onClick={() => setConfirming(true)}
          aria-label={t.call}
          data-testid="care-call-btn"
        >
          <PhoneIcon size={32} />
        </button>
      )}
    </div>
  );
}
