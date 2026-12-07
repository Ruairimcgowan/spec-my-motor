/** A simple side-on car silhouette in the car's paint colour (we don't host dealer photos yet). */
export function CarSwatch({ hex, className = "" }: { hex: string | null; className?: string }) {
  const fill = hex ?? "#9aa0a6";
  return (
    <svg viewBox="0 0 200 80" className={className} role="img" aria-label="Car colour">
      <rect width="200" height="80" fill="#eef0ec" />
      <path
        d="M18 56 C18 46 26 42 40 40 L62 38 C72 28 86 22 104 22 C122 22 136 28 148 38 L170 41 C180 43 184 48 184 56 Z"
        fill={fill}
        stroke="rgba(0,0,0,.25)"
        strokeWidth="1"
      />
      <path d="M72 38 C80 30 90 27 103 27 C116 27 127 31 136 38 Z" fill="rgba(255,255,255,.55)" />
      <circle cx="54" cy="57" r="11" fill="#22252a" />
      <circle cx="54" cy="57" r="5" fill="#9aa0a6" />
      <circle cx="150" cy="57" r="11" fill="#22252a" />
      <circle cx="150" cy="57" r="5" fill="#9aa0a6" />
    </svg>
  );
}
