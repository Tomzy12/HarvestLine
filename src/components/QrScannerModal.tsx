import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  X,
  Upload,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  Keyboard,
} from 'lucide-react';
import {
  parseHarvestLineQr,
  type ParsedQrResult,
} from '../utils/qrPayloads';

interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  expectedOrderCode?: string;
  onHandoverVerified?: (orderCode: string, pin: string) => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  isOpen,
  onClose,
  title = 'Scan HarvestLine QR Code',
  subtitle = 'Verify a sealed crate tag, delivery receipt, produce lot sticker, or buyer handover QR.',
  expectedOrderCode,
  onHandoverVerified,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [mode, setMode] = useState<'camera' | 'manual'>('camera');
  const [cameraError, setCameraError] = useState('');
  const [manualText, setManualText] = useState('');
  const [result, setResult] = useState<ParsedQrResult | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedRaw = useCallback(
    (raw: string) => {
      stopCamera();
      const parsed = parseHarvestLineQr(raw);
      setResult(parsed);
    },
    [stopCamera]
  );

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setResult(null);
      setManualText('');
      setCameraError('');
      setMode('camera');
      return;
    }

    if (mode !== 'camera' || result) {
      stopCamera();
      return;
    }

    let cancelled = false;

    const startCamera = async () => {
      setCameraError('');
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(
          'Live camera is not available in this browser. Upload a QR photo or paste the code below.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const tick = () => {
          if (cancelled || !videoRef.current || !canvasRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const found = jsQR(imgData.data, imgData.width, imgData.height);
              if (found?.data) {
                handleDecodedRaw(found.data);
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setCameraError(
            'Camera permission was denied or unavailable. Upload a photo of the QR code or enter the code text below.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, mode, result, stopCamera, handleDecodedRaw]);

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Invalid image'));
        img.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const found = jsQR(imgData.data, imgData.width, imgData.height);
      URL.revokeObjectURL(url);
      if (found?.data) {
        handleDecodedRaw(found.data);
      } else {
        setCameraError('No readable QR code found in that photo. Try a closer, clearer shot.');
      }
    } catch {
      setCameraError('Could not read the selected image file.');
    } finally {
      e.target.value = '';
    }
  };

  if (!isOpen) return null;

  const isOrderMismatch =
    expectedOrderCode &&
    result &&
    'orderCode' in result &&
    result.orderCode.toUpperCase() !== expectedOrderCode.toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#DCE3DA] overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4EAE2]">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[#14281D] inline-flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#1B6B3A]" />
              <span>{title}</span>
            </h2>
            <p className="text-xs text-[#526058] mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR scanner"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#35473D] hover:bg-[#F1F5EF]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {!result && (
            <>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#EDF2EC] rounded-xl">
                <button
                  type="button"
                  onClick={() => setMode('camera')}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                    mode === 'camera'
                      ? 'bg-white text-[#14281D] shadow-xs'
                      : 'text-[#4B5B51]'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Camera Scan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('manual')}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                    mode === 'manual'
                      ? 'bg-white text-[#14281D] shadow-xs'
                      : 'text-[#4B5B51]'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  <span>Paste Code</span>
                </button>
              </div>

              {mode === 'camera' ? (
                <div className="space-y-3">
                  <div className="relative aspect-square max-h-[260px] w-full mx-auto rounded-2xl overflow-hidden bg-[#14281D] flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-8 border-2 border-white/80 rounded-2xl pointer-events-none" />
                    <canvas ref={canvasRef} className="hidden" />
                  </div>

                  {cameraError && (
                    <p className="text-xs text-[#7A4100] bg-[#FEF7EC] border border-[#F5D0A9] rounded-xl px-3.5 py-2.5">
                      {cameraError}
                    </p>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImageFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] text-xs font-semibold text-[#14281D] hover:bg-[#EDF5F0] inline-flex items-center justify-center gap-2"
                  >
                    <Upload className="w-4 h-4 text-[#1B6B3A]" />
                    <span>Upload QR Photo Instead</span>
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (manualText.trim()) handleDecodedRaw(manualText.trim());
                  }}
                  className="space-y-3"
                >
                  <label className="block text-xs font-semibold text-[#35473D]">
                    Paste QR Code Payload
                  </label>
                  <input
                    type="text"
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    placeholder="e.g., HL1|HANDOVER|HL-4821K|4921|..."
                    className="w-full min-h-[44px] px-3.5 py-2 text-xs font-mono bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
                  />
                  <button
                    type="submit"
                    disabled={!manualText.trim()}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:opacity-50"
                  >
                    Verify Code
                  </button>
                </form>
              )}
            </>
          )}

          {result && (
            <div className="space-y-3">
              {result.kind === 'handover' && (
                <div
                  className={`rounded-xl border p-4 space-y-2 text-xs ${
                    result.checksumValid && !isOrderMismatch
                      ? 'bg-[#EDF5F0] border-[#C7DEC9] text-[#14532D]'
                      : 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {result.checksumValid && !isOrderMismatch ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#1B6B3A]" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <p className="font-semibold">
                        {isOrderMismatch
                          ? `Wrong Order QR (Expected ${expectedOrderCode})`
                          : result.checksumValid
                            ? 'Verified Buyer Delivery Handover QR'
                            : 'Warning: Handover QR Checksum Invalid'}
                      </p>
                      <p className="font-mono">
                        Order: <strong>{result.orderCode}</strong> · PIN:{' '}
                        <strong>{result.pin}</strong>
                      </p>
                    </div>
                  </div>
                  {result.checksumValid &&
                    !isOrderMismatch &&
                    onHandoverVerified && (
                      <button
                        type="button"
                        onClick={() => {
                          onHandoverVerified(result.orderCode, result.pin);
                          onClose();
                        }}
                        className="w-full mt-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D]"
                      >
                        Apply Handover PIN ({result.pin}) &amp; Continue
                      </button>
                    )}
                </div>
              )}

              {result.kind === 'crate' && (
                <div
                  className={`rounded-xl border p-4 space-y-1.5 text-xs ${
                    isOrderMismatch
                      ? 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
                      : 'bg-[#EDF5F0] border-[#C7DEC9] text-[#14532D]'
                  }`}
                >
                  <p className="font-semibold inline-flex items-center gap-1.5">
                    {isOrderMismatch ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-[#1B6B3A]" />
                    )}
                    <span>
                      {isOrderMismatch
                        ? `Crate Mismatch (Belongs to ${result.orderCode})`
                        : 'Sealed Crate / Bulk Tag Verified'}
                    </span>
                  </p>
                  <p className="font-mono">
                    Order: <strong>{result.orderCode}</strong> · Tag:{' '}
                    <strong>{result.crateLabel}</strong>
                  </p>
                  <p>
                    Origin / Dock: <strong>{result.hubDock}</strong> · Agreement:{' '}
                    <span className="font-mono">{result.agreementRef}</span>
                  </p>
                </div>
              )}

              {result.kind === 'receipt' && (
                <div className="rounded-xl border border-[#C7DEC9] bg-[#EDF5F0] p-4 space-y-1.5 text-xs text-[#14532D]">
                  <p className="font-semibold inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#1B6B3A]" />
                    <span>HarvestLine Receipt QR Verified</span>
                  </p>
                  <p className="font-mono">
                    Order: <strong>{result.orderCode}</strong> · Check:{' '}
                    <strong>{result.verifyCode}</strong>
                  </p>
                  <p className="font-mono">
                    Agreement: {result.agreementRef} · Base Ref: ${result.totalUsd.toFixed(2)} USD
                  </p>
                </div>
              )}

              {result.kind === 'lot' && (
                <div
                  className={`rounded-xl border p-4 space-y-1.5 text-xs ${
                    result.checksumValid
                      ? 'bg-[#EDF5F0] border-[#C7DEC9] text-[#14532D]'
                      : 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
                  }`}
                >
                  <p className="font-semibold inline-flex items-center gap-1.5">
                    {result.checksumValid ? (
                      <CheckCircle2 className="w-4 h-4 text-[#1B6B3A]" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                    <span>
                      {result.checksumValid
                        ? 'Produce Lot Sticker Verified'
                        : 'Warning: Lot Tag Checksum Invalid'}
                    </span>
                  </p>
                  <p className="font-mono">
                    Code: <strong>{result.shortcode}</strong> · Origin:{' '}
                    <strong>{result.origin}</strong>
                  </p>
                  <p>
                    Unit: {result.unit} (Min {result.minQty}) · {result.harvestLabel}
                  </p>
                </div>
              )}

              {result.kind === 'unknown' && (
                <div className="rounded-xl border border-[#F5D0A9] bg-[#FEF7EC] p-4 space-y-1.5 text-xs text-[#7A4100]">
                  <p className="font-semibold inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Unrecognized QR Format</span>
                  </p>
                  <p className="font-mono break-all text-[11px]">{result.raw}</p>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="flex-1 min-h-[42px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7]"
                >
                  Scan Another
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A]"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
