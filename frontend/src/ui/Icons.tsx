/** Ícones e ilustrações inline (sem requisições extras, funcionam offline). */

export function Logo() {
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true">
      <defs>
        <linearGradient id="sn-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4F46E5" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#sn-g)" />
      <path d="M256 124A132 132 0 1 1 124 256" fill="none" stroke="#fff" strokeWidth="46" strokeLinecap="round" />
      <circle cx="256" cy="256" r="40" fill="#fff" />
    </svg>
  );
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function Chevron({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...stroke}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

export function ThemeIcon({ mode }: { mode: 'system' | 'light' | 'dark' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
      {mode === 'light' && (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      )}
      {mode === 'dark' && <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />}
      {mode === 'system' && (
        <>
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M8 20h8M12 16v4" />
        </>
      )}
    </svg>
  );
}

export function EmptyArt() {
  return (
    <svg viewBox="0 0 132 132" aria-hidden="true">
      <circle cx="66" cy="66" r="60" fill="var(--accent-soft)" />
      <circle cx="66" cy="66" r="38" fill="none" stroke="var(--border)" strokeWidth="10" />
      <path d="M66 28A38 38 0 0 1 104 66" fill="none" stroke="var(--accent)" strokeWidth="10" strokeLinecap="round" />
      <circle cx="66" cy="66" r="9" fill="var(--accent)" />
    </svg>
  );
}
