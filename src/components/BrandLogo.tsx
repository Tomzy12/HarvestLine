import React from 'react';

export const HARVESTLINE_LOGO_PATH =
  '/src/assets/images/harvestline_logo_1797617626463.jpg';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  lowBandwidth?: boolean;
  wordmarkClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-12 h-12 rounded-xl',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'sm',
  showWordmark = true,
  lowBandwidth = false,
  wordmarkClassName = 'font-display text-xl font-bold tracking-tight text-[#14281D]',
}) => {
  const boxClass = SIZE_CLASSES[size];

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      {lowBandwidth ? (
        <span
          aria-hidden="true"
          className={`${boxClass} border border-[#DCE3DA] bg-[#F8FAF7] inline-flex items-center justify-center overflow-hidden shrink-0`}
        >
          <svg
            viewBox="0 0 64 64"
            fill="none"
            className="w-full h-full p-1"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M17 33C15 21 24 12 36 14"
              stroke="#14281D"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle cx="42" cy="17" r="3" fill="#D99B26" />
            <path
              d="M18 48C22 36 30 26 48 22C47 36 38 46 25 46"
              fill="#1B6B3A"
            />
            <path
              d="M21 47C26 40 31 39 33 35C35 31 31 28 38 25"
              stroke="#F8FAF7"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </svg>
        </span>
      ) : (
        <img
          src={HARVESTLINE_LOGO_PATH}
          alt="HarvestLine logo"
          referrerPolicy="no-referrer"
          className={`${boxClass} object-cover border border-[#DCE3DA] bg-[#F8FAF7] shrink-0`}
        />
      )}
      {showWordmark && <span className={wordmarkClassName}>HarvestLine</span>}
    </span>
  );
};
