// Muestra la foto de la cancha o, si no tiene, una ilustración SVG de la cancha.
export default function CourtImage({ court, className = '', rounded = true }) {
  const photo = court.photos?.[0];
  if (photo) {
    return <img src={photo} alt={`Foto de ${court.name}`} className={`court-img ${className}`} loading="lazy" />;
  }
  const t = court.theme || { grass: '#1f9d55', grass2: '#178a49', sky: '#0e3b24' };
  const id = `g-${court.id}`;
  const stripes = court.type === 'Fútbol 11' ? 10 : court.type === 'Fútbol 7' ? 8 : 6;
  return (
    <svg className={`court-img ${className}`} viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Ilustración de ${court.name}`} style={{ borderRadius: rounded ? undefined : 0 }}>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={t.sky} />
          <stop offset="1" stopColor="#07100b" />
        </linearGradient>
        <radialGradient id={`${id}-light`} cx="0.5" cy="0" r="0.9">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="240" fill={`url(#${id}-sky)`} />
      {/* Reflectores */}
      {[40, 360].map((x) => (
        <g key={x}>
          <line x1={x} y1="12" x2={x} y2="95" stroke="#2b3a31" strokeWidth="4" />
          <rect x={x - 14} y="6" width="28" height="10" rx="3" fill="#e9fff2" />
        </g>
      ))}
      {/* Cancha en perspectiva */}
      <g>
        <polygon points="70,95 330,95 400,240 0,240" fill={t.grass} />
        {Array.from({ length: stripes }).map((_, i) => {
          if (i % 2) return null;
          const y1 = 95 + (145 / stripes) * i;
          const y2 = 95 + (145 / stripes) * (i + 1);
          const lx = (y) => 70 - ((y - 95) / 145) * 70;
          const rx = (y) => 330 + ((y - 95) / 145) * 70;
          return <polygon key={i} points={`${lx(y1)},${y1} ${rx(y1)},${y1} ${rx(y2)},${y2} ${lx(y2)},${y2}`} fill={t.grass2} />;
        })}
        <g fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2.5">
          <polygon points="88,103 312,103 372,232 28,232" />
          <line x1="200" y1="103" x2="200" y2="232" />
          <ellipse cx="200" cy="160" rx="42" ry="20" />
          <polygon points="88,135 120,135 108,200 58,200" />
          <polygon points="312,135 280,135 292,200 342,200" />
        </g>
        <circle cx="214" cy="172" r="6" fill="#fff" />
      </g>
      <rect width="400" height="240" fill={`url(#${id}-light)`} />
    </svg>
  );
}
