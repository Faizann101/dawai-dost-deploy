import React, { useEffect, useRef } from 'react';
import jsQR from 'jsqr';
import { CloseIcon } from '../icons';

/**
 * Full-screen camera QR reader (no text). Calls onResult(text) once a QR is read.
 * Uses jsQR on video frames, so it works on Android Chrome, iOS Safari and in the Capacitor web view.
 */
export function QrScanner({ onResult, onCancel, t }) {
  const video = useRef(null);
  const canvas = useRef(null);

  useEffect(() => {
    let stream = null;
    let raf = 0;
    let done = false;

    const tick = () => {
      if (done) return;
      const v = video.current;
      const c = canvas.current;
      if (v && c && v.readyState >= 2 && v.videoWidth) {
        const w = 480;
        const h = Math.round((v.videoHeight / v.videoWidth) * w);
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(v, 0, 0, w, h);
        const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
        if (code?.data) {
          done = true;
          onResult(code.data);
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((s) => {
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          video.current.play().catch(() => {});
        }
        raf = requestAnimationFrame(tick);
      })
      .catch(() => onCancel(true));

    return () => {
      done = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [onResult, onCancel]);

  return (
    <div className="dd-sheet-backdrop" role="dialog" aria-modal="true" aria-label={t.scan} data-testid="qr-scanner">
      <div className="dd-sheet-panel dd-glass" style={{ alignItems: 'center' }}>
        <button type="button" className="dd-sheet-close" onClick={() => onCancel(false)} aria-label={t.cancel}>
          <CloseIcon size={24} />
        </button>
        <video ref={video} playsInline muted style={{ width: '100%', maxWidth: 420, borderRadius: 18 }} />
        <canvas ref={canvas} style={{ display: 'none' }} />
      </div>
    </div>
  );
}
