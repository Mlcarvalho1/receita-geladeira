export function Logo({ size = 32, invertido = false }: { size?: number; invertido?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill={invertido ? "#FFFFFF" : "#006DCC"} />
      <path d="M18 33l9 9 19-20" fill="none" stroke={invertido ? "#006DCC" : "#FFFFFF"} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
