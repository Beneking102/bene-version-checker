/** Releases on a time line, the marked one is in trouble. */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="logo-edge" x1="3" y1="2" x2="29" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#b3d3ff" />
          <stop offset="1" stopColor="#8fa8ff" />
        </linearGradient>
      </defs>
      <rect x="2.5" y="2.5" width="27" height="27" rx="8" fill="#84b8ff" fillOpacity=".1" stroke="url(#logo-edge)" strokeWidth="2.5" />
      <path d="M8 20.5h6M14 20.5c3 0 3-9 6-9h4" fill="none" stroke="#84b8ff" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round" />
      <circle cx="9.5" cy="20.5" r="3" fill="#ff7486" />
      <circle cx="22.5" cy="11.5" r="3.5" fill="#b3d3ff" />
    </svg>
  );
}
