import React from 'react';

interface ReflexionLogoProps {
  size?: number;
  className?: string;
}

/**
 * Geometric vector emblem for Reflexion: interlocking white "R" and steel-grey left-pointing chevron.
 */
export const ReflexionLogo: React.FC<ReflexionLogoProps> = ({ size = 34, className }) => {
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
      <polygon
        points="21.62,21.12 35.11,21.12 17.61,40.29 35.88,60.00 22.27,60.00 4.09,40.30"
        fill="#73737B"
      />
      <polygon
        points="4.08,4.00 41.74,4.00 59.91,23.75 42.98,42.18 59.92,59.99 45.27,59.99 21.73,35.26 35.80,35.26 46.38,23.76 37.60,14.21 13.51,14.21"
        fill="#F4F3F1"
      />
    </svg>
  );
};
