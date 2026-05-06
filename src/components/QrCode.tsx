import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface Props {
  value: string;
  size?: number;
  className?: string;
}

const QrCode: React.FC<Props> = ({ value, size = 192, className }) => {
  const [src, setSrc] = useState<string>('');
  useEffect(() => {
    QRCode.toDataURL(value, { width: size, margin: 1, errorCorrectionLevel: 'M' })
      .then(setSrc)
      .catch(() => setSrc(''));
  }, [value, size]);
  if (!src) return <div style={{ width: size, height: size }} className={`bg-muted animate-pulse rounded ${className || ''}`} />;
  return <img src={src} alt="QR Code 2FA" width={size} height={size} className={className} />;
};

export default QrCode;
