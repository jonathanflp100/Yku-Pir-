import React from 'react';

interface LogoProps {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function Logo({ variant = 'dark', size = 'md', className = '' }: LogoProps) {
  const iconSize = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';
  const textColor = variant === 'light' ? 'text-white' : 'text-[#08324A]';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 120 120"
        className={`${iconSize} shrink-0`}
        aria-hidden="true"
      >
        <path
          d="M60 6 C60 6 18 52 18 76 a42 42 0 0 0 84 0 C102 52 60 6 60 6Z"
          fill="#0E7C86"
        />
        <path
          d="M24 80 q12 -8 24 0 t24 0 t24 0 v6 a40 40 0 0 1 -72 0Z"
          fill="#3EC1C9"
        />
        <ellipse cx="56" cy="64" rx="20" ry="10" fill="#F28C28" />
        <path d="M74 64 l14 -9 v18Z" fill="#F28C28" />
        <circle cx="45" cy="62" r="2.6" fill="#08324A" />
        <path
          d="M36 92 q24 10 48 0"
          stroke="#FFFFFF"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
      <span className={`font-display font-bold tracking-tight ${textSize} ${textColor}`}>
        Ykuá Pirá
      </span>
    </span>
  );
}
