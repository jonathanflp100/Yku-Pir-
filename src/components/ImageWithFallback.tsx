import React, { useState } from 'react';
import { Waves } from 'lucide-react';

interface ImageWithFallbackProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function ImageWithFallback({
  src,
  alt,
  className = '',
  fallbackTitle,
}: ImageWithFallbackProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#08324A] via-[#0E7C86] to-[#3EC1C9] text-white p-6 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Waves className="w-10 h-10 text-[#FFF6E6]/80 mb-2" />
        {fallbackTitle && (
          <span className="font-display text-sm font-semibold text-center text-[#FFF6E6]">
            {fallbackTitle}
          </span>
        )}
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
