/**
 * An option name that explains itself: hovering over it (or focusing/tapping the ⓘ button)
 * shows a short description. Pure CSS, so it works in server and client components.
 */
export function InfoTip({
  label,
  children,
}: {
  label: React.ReactNode;
  /** The explanation. Nothing to explain → just the label. */
  children?: React.ReactNode;
}) {
  if (!children) return <>{label}</>;
  return (
    <span className="group relative inline">
      <span className="cursor-help decoration-dotted underline-offset-2 group-hover:underline">
        {label}
      </span>
      <button
        type="button"
        className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full border border-line align-[-2px] text-[10px] leading-none text-muted hover:border-brand hover:text-brand focus:border-brand focus:text-brand focus:outline-none"
        aria-label="What is this?"
      >
        i
      </button>
      <span
        role="tooltip"
        className="invisible absolute top-full left-0 z-30 mt-1 w-72 max-w-[80vw] rounded-lg border border-line bg-white p-3 text-xs leading-relaxed font-normal text-foreground opacity-0 shadow-lg transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
      >
        {children}
      </span>
    </span>
  );
}
