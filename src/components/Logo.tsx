import { useId } from 'react';

interface LogoProps {
  size?: number;
  className?: string;
}

/** BestNotes mark: a cream page with a highlighter swipe on an ink-blue badge. */
export function Logo({ size = 32, className }: LogoProps) {
  // Unique gradient ids so several logos can live in the same document
  // (for example the desktop sidebar and the mobile top bar).
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const badgeId = `bn-badge-${uid}`;
  const pageId = `bn-page-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="BestNotes"
    >
      <defs>
        <linearGradient id={badgeId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1E3566" />
          <stop offset="1" stopColor="#3567B8" />
        </linearGradient>
        <linearGradient id={pageId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFDF7" />
          <stop offset="1" stopColor="#F4EDDD" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${badgeId})`} />
      <g transform="rotate(-5 32 32)">
        <rect x="17" y="10" width="30" height="44" rx="4" fill={`url(#${pageId})`} />
        <path d="M41 10 L47 16 L41 16 Z" fill="#E7DECB" />
        <rect x="22" y="25" width="20" height="2.6" rx="1.3" fill="#CBD6E9" />
        <rect x="22" y="31" width="16" height="2.6" rx="1.3" fill="#CBD6E9" />
        <rect x="22" y="37" width="20" height="2.6" rx="1.3" fill="#CBD6E9" />
      </g>
      <path d="M12 47 Q30 40 52 44" stroke="#C9F26B" strokeWidth="6" strokeLinecap="round" opacity="0.92" />
      <rect x="35.5" y="8.5" width="5.5" height="12" rx="1.2" fill="#F2B23C" transform="rotate(-5 38 14)" />
    </svg>
  );
}
