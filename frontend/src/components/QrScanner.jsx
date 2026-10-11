import React, { useEffect, useRef, useState } from 'react';
import { Camera, XCircle } from 'lucide-react';

const SCANNER_REGION_ID = 'qr-scanner-region';

export default function QrScanner({ isOpen, onDecode, onClose }) {
  const scannerRef = useRef(null);
  const decodedRef = useRef(false);
  const onDecodeRef = useRef(onDecode);
  const [error, setError] = useState('');
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    onDecodeRef.current = onDecode;
  }, [onDecode]);

  useEffect(() => {
    if (!isOpen) return undefined;

    let cancelled = false;
    decodedRef.current = false;
    setError('');
    setIsStarting(true);

    const stopScanner = () => {
      const active = scannerRef.current;
      scannerRef.current = null;
      if (active) {
        active.stop().then(() => active.clear()).catch(() => {});
      }
    };

    const startScanner = async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        if (cancelled) return;

        const scanner = new Html5Qrcode(SCANNER_REGION_ID);
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => {
            if (decodedRef.current) return;
            decodedRef.current = true;
            stopScanner();
            onDecodeRef.current(decodedText);
          },
          () => {}
        );

        if (cancelled) {
          scanner.stop().then(() => scanner.clear()).catch(() => {});
          return;
        }
        setIsStarting(false);
      } catch (err) {
        if (cancelled) return;
        setIsStarting(false);
        setError('Camera could not be started. Allow camera access in your browser, or use the manual machine ID search instead.');
        console.warn('QR scanner could not start:', err);
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      stopScanner();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="panel max-h-[92vh] w-full overflow-y-auto sm:max-w-sm">
        <div className="panel-h">
          <h3 className="panel-title flex items-center gap-2">
            <Camera className="h-4 w-4 text-accent" aria-hidden="true" />
            Scan machine QR
          </h3>
          <button onClick={onClose} className="btn btn-ghost h-8 w-8 px-0" aria-label="Close scanner">
            <XCircle className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-3">
          {error ? (
            <p className="border border-locked bg-locked/10 p-3 text-xs text-ink" role="alert">
              {error}
            </p>
          ) : (
            <div
              id={SCANNER_REGION_ID}
              className="aspect-square w-full overflow-hidden border border-line bg-inset"
            />
          )}

          <p className="text-[11px] text-muted">
            Point the camera at the QR tag on the machine.
            {isStarting ? ' Starting camera...' : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
