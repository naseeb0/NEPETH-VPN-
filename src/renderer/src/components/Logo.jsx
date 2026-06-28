// Nepeth mark — a protective shield (VPN security) holding a bold "N",
// on a rounded indigo tile. Shared by the sidebar and the app icon.
export function Logo({ size = 24, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Nepeth"
    >
      <defs>
        <linearGradient id="nepeth-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#nepeth-mark)" />
      <path
        d="M32 13 L49 19.5 V32 C49 41.6 41.7 48.6 32 51.7 C22.3 48.6 15 41.6 15 32 V19.5 Z"
        fill="#ffffff"
      />
      <path
        d="M26 41 V24 L38 41 V24"
        fill="none"
        stroke="#4f46e5"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
