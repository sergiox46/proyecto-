/** Cancha de noche dibujada en SVG: pesa menos de 1 KB y no depende de la señal. */
export function ArteCancha({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice" aria-hidden className={className}>
      <defs>
        <linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a1220" />
          <stop offset="1" stopColor="#1f3a44" />
        </linearGradient>
        <linearGradient id="pasto" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f7d4a" />
          <stop offset="1" stopColor="#14492b" />
        </linearGradient>
        <radialGradient id="foco">
          <stop offset="0" stopColor="#fff" stopOpacity=".95" />
          <stop offset=".25" stopColor="#e4f4ff" stopOpacity=".4" />
          <stop offset="1" stopColor="#e4f4ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="120" height="120" fill="url(#cielo)" />
      <path d="M0 58h120v62H0z" fill="url(#pasto)" />
      <path d="M0 68h120v9H0zM0 89h120v13H0z" fill="#fff" opacity=".045" />
      <g stroke="#0a1220" strokeWidth="1.6">
        <path d="M22 58V24M98 58V24" />
      </g>
      <path d="M0 50h120v8H0z" fill="#0d1a24" />
      <g fill="none" stroke="#eef7f0" strokeWidth="1.3" opacity=".85">
        <path d="M30 62h60l34 58H-4z" />
        <path d="M12.500 92h95" />
        <ellipse cx="60" cy="92" rx="17" ry="8" />
        <path d="M44 62l-3 7h38l-3-7" />
        <path d="M52 62v-8h16v8" />
      </g>
      <circle cx="22" cy="24" r="17" fill="url(#foco)" />
      <circle cx="98" cy="24" r="17" fill="url(#foco)" />
    </svg>
  )
}
