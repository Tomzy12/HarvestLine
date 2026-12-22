import React, { useEffect, useState } from 'react';
import { generateQrDataUrl } from '../utils/qrPayloads';

interface QrCodeImageProps {
  value: string;
  size?: number;
  alt: string;
  className?: string;
}

export const QrCodeImage: React.FC<QrCodeImageProps> = ({
  value,
  size = 160,
  alt,
  className = '',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    void generateQrDataUrl(value, Math.max(size * 2, 240))
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] flex items-center justify-center text-[10px] font-mono text-[#526058] ${className}`}
      >
        QR...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={alt}
      className={`rounded-xl border border-[#DCE3DA] bg-white p-1.5 object-contain ${className}`}
    />
  );
};
