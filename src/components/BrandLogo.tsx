interface BrandLogoProps {
  size?: number
  className?: string
}

export function BrandLogo({ size = 36, className = '' }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Solid Deep Petrol squircle badge */}
      <rect x="2" y="2" width="36" height="36" rx="10" fill="#0F4C5C" />
      <rect
        x="2.5"
        y="2.5"
        width="35"
        height="35"
        rx="9.5"
        stroke="#FAF8F3"
        strokeOpacity="0.16"
      />

      {/* Warm paper receipt with clean folded corner & serrated bottom */}
      <path
        d="M12 10.5C12 9.67157 12.6716 9 13.5 9H23L28 14V30.4L25.3 28.6L22.65 30.4L20 28.6L17.35 30.4L14.7 28.6L12 30.4V10.5Z"
        fill="#FAF8F3"
      />

      {/* Terracotta folded corner accent */}
      <path d="M23 9V13C23 13.5523 23.4477 14 24 14H28L23 9Z" fill="#D97706" />

      {/* Crisp receipt ledger lines */}
      <rect x="15" y="14.5" width="6.5" height="2" rx="1" fill="#0F4C5C" />
      <rect x="15" y="18.8" width="10" height="1.8" rx="0.9" fill="#A8A29E" />
      <rect x="15" y="22.4" width="6" height="1.8" rx="0.9" fill="#A8A29E" />
      <rect x="22.2" y="22.4" width="2.8" height="1.8" rx="0.9" fill="#C2410C" />
    </svg>
  )
}
