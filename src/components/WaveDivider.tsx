import React from 'react';

interface WaveDividerProps {
  fillColor?: string;
  bgColor?: string;
  flip?: boolean;
}

export function WaveDivider({
  fillColor = '#F5FAFA',
  bgColor = 'transparent',
  flip = false,
}: WaveDividerProps) {
  return (
    <div
      className={`w-full overflow-hidden leading-none select-none pointer-events-none ${
        flip ? 'rotate-180' : ''
      }`}
      style={{ backgroundColor: bgColor }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 72"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-10 sm:h-14 md:h-16 block"
        preserveAspectRatio="none"
      >
        <path
          d="M0 32C180 68 360 68 540 36C720 4 900 4 1080 36C1260 68 1350 54 1440 32V72H0V32Z"
          fill={fillColor}
        />
      </svg>
    </div>
  );
}
