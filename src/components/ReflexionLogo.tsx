import React, { useId } from 'react';

interface ReflexionLogoProps {
  size?: number;
  className?: string;
}

/**
 * Vector emblem for Reflexion: crimson double octagon pierced by an ascending pulse line.
 */
export const ReflexionLogo: React.FC<ReflexionLogoProps> = ({ size = 34, className }) => {
  const uid = useId().replace(/:/g, '');
  const maskId = `reflexion-cut-${uid}`;
  const glowId = `reflexion-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <filter id={glowId} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="0" stdDeviation="1.6" floodColor="#f43f5e" floodOpacity="0.5" />
        </filter>
        <mask id={maskId}>
          <rect width="64" height="64" fill="white" />
          <polyline
            points="6,41 13,41 16.5,31 21,50 28.5,35 33,40 42.5,24 46,11 49.5,30 53,22 58,22"
            stroke="black"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="miter"
          />
        </mask>
      </defs>

      <g filter={`url(#${glowId})`}>
        <g mask={`url(#${maskId})`}>
          <polygon
            points="24,10 40,10 52,22 52,42 40,54 24,54 12,42 12,22"
            stroke="#f43f5e"
            strokeWidth="2.5"
            strokeLinejoin="miter"
          />
          <polygon
            points="25.5,13.5 38.5,13.5 48.5,23.5 48.5,40.5 38.5,50.5 25.5,50.5 15.5,40.5 15.5,23.5"
            stroke="#e11d48"
            strokeWidth="1.9"
            strokeLinejoin="miter"
          />
        </g>

        <polyline
          points="6,41 13,41 16.5,31 21,50 28.5,35 33,40 42.5,24 46,11 49.5,30 53,22 58,22"
          stroke="#f43f5e"
          strokeWidth="2.7"
          strokeLinecap="round"
          strokeLinejoin="miter"
        />
      </g>
    </svg>
  );
};
