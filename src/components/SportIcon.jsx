import * as Icons from "lucide-react";

const CANDIDATES = {
  fitness: ["Dumbbell"],
  football: ["Goal", "Trophy"],
  volleyball: ["Volleyball", "CircleDot"],
  handball: ["Globe", "CircleDot"],
  squash: ["Swords", "Zap"],
  swimming: ["Waves"],
};

function Svg({ size, children }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const CUSTOM = {
  tennis: (size) => (
    <Svg size={size}>
      <circle cx="12" cy="12" r="9" />
      <path d="M5.2 5.8c3.2 2.4 3.2 9.9 0 12.4" />
      <path d="M18.8 5.8c-3.2 2.4-3.2 9.9 0 12.4" />
    </Svg>
  ),
  basketball: (size) => (
    <Svg size={size}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3v18" />
      <path d="M5.6 5.6c3.5 3.5 3.5 9.3 0 12.8" />
      <path d="M18.4 5.6c-3.5 3.5-3.5 9.3 0 12.8" />
    </Svg>
  ),
  padel: (size) => (
    <Svg size={size}>
      <path d="M10 3a5.5 5.5 0 0 0-3.5 9.6c1 .9 2 1.4 3 1.4h1c1 0 2-.5 3-1.4A5.5 5.5 0 0 0 10 3z" transform="translate(1 0)" />
      <path d="M11.5 14v3.5" />
      <path d="M10 17.5h3v3h-3z" />
      <circle cx="10" cy="7" r=".6" />
      <circle cx="12.5" cy="7" r=".6" />
      <circle cx="11.2" cy="9.5" r=".6" />
    </Svg>
  ),
};

export default function SportIcon({ type, fallback, size = 26 }) {
  const key = String(type || "").toLowerCase();

  const custom = Object.keys(CUSTOM).find((k) => key.includes(k));
  if (custom) return CUSTOM[custom](size);

  const match = Object.keys(CANDIDATES).find((k) => key.includes(k));
  const name = match && CANDIDATES[match].find((n) => Icons[n]);
  if (!name) return <span aria-hidden="true">{fallback}</span>;
  const Icon = Icons[name];
  return <Icon size={size} strokeWidth={1.6} aria-hidden="true" />;
}