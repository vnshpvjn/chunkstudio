import React from 'react';

interface BrandIconProps {
  className?: string;
}

export function BrandIcon({ className = 'h-6 w-6' }: BrandIconProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect
        width="32"
        height="32"
        rx="7.5"
        className="fill-[#1F1F1F] dark:fill-[#E2E2E2]"
      />
      <rect
        x="7"
        y="8"
        width="18"
        height="4"
        rx="1.25"
        className="fill-[#F4F4F4] dark:fill-[#141414]"
      />
      <rect
        x="7"
        y="14"
        width="12"
        height="4"
        rx="1.25"
        className="fill-[#F4F4F4] dark:fill-[#141414]"
      />
      <rect
        x="21"
        y="14"
        width="4"
        height="4"
        rx="1.25"
        className="fill-[#8E8E8E] dark:fill-[#6E6E6E]"
      />
      <rect
        x="7"
        y="20"
        width="15"
        height="4"
        rx="1.25"
        className="fill-[#F4F4F4] dark:fill-[#141414]"
      />
    </svg>
  );
}
