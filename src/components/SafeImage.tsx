import { useState } from 'react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  accentColor?: string;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
  accentColor = '#0284C7',
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-slate-100 dark:bg-[#0A111D] text-slate-500 dark:text-slate-300 select-none ${className}`}
        style={{
          backgroundImage: `radial-gradient(circle at 25% 25%, ${accentColor}1f, transparent 60%)`,
        }}
      >
        <span className="text-3xl">{fallbackLabel || '🤖'}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
