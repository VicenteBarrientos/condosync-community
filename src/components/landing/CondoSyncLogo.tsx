interface LogoProps {
  className?: string;
}

/**
 * CondoSync original logo — blue rounded square with a house line art and a green checkmark.
 */
export function CondoSyncLogo({ className }: LogoProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="CondoSync"
    >
      <rect width="40" height="40" rx="10" fill="#2563EB" />
      <path
        d="M9 32V13.5L20 8l11 5.5V32"
        stroke="white"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15.5 32v-9h9v9"
        stroke="white"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.5 20.5l3.4 3.4L25 16"
        stroke="#4ADE80"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
