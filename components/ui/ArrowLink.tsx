/**
 * Framer "View All Button": mono text + right arrow. On hover the arrow slides
 * in (17px -> 8px gap), 4px side padding appears and a 2px dark underline draws.
 */
export function ArrowLink({
  href,
  onClick,
  download,
  children,
  className = "",
  diagonal = false,
  down = false,
  icon,
}: {
  href?: string;
  onClick?: () => void;
  download?: string;
  children: React.ReactNode;
  className?: string;
  diagonal?: boolean;
  down?: boolean;
  /** Replaces the arrow (e.g. a printer or download glyph). */
  icon?: React.ReactNode;
}) {
  // With an icon (Print, Download) the box never changes size on hover, so neighbouring buttons stay put:
  // the text and icon just slide 1px towards each other, and the underline draws.
  const cls = `group relative inline-flex h-[30px] w-max items-center ${icon ? "px-1" : "px-0 transition-[padding] duration-200 hover:px-1"} font-mono text-[13px] uppercase tracking-[0.18em] leading-[25px] text-pigment after:pointer-events-none after:absolute after:inset-0 after:border-b-2 after:border-transparent after:transition-colors after:duration-200 hover:text-brand hover:after:border-brand ${className}`;
  const inner = (
    <span className={`flex items-center ${icon ? "gap-2" : "gap-[9px] transition-[gap] duration-200 group-hover:gap-1.5"}`}>
      <span className={icon ? "transition-transform duration-200 group-hover:translate-x-[1px]" : undefined}>{children}</span>
      {icon ? <span className="transition-transform duration-200 group-hover:-translate-x-[1px]">{icon}</span> : (
      <svg width="12" height="12" viewBox="0 0 15 15" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={down ? "rotate-90" : ""}>
        {diagonal ? (
          <path d="M 0 6.058 L 12.115 6.058 M 6.058 12.115 L 12.115 6.058 L 6.058 0" transform="translate(1.154 1.154) rotate(-45 6 6)" />
        ) : (
          <path d="M 1.154 7.212 L 13.269 7.212 M 7.212 13.269 L 13.269 7.212 L 7.212 1.154" />
        )}
      </svg>
      )}
    </span>
  );
  if (!href) {
    return (
      <button type="button" onClick={onClick} className={cls}>
        {inner}
      </button>
    );
  }
  const external = /^https?:/.test(href);
  return (
    <a href={href} download={download} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={cls}>
      {inner}
    </a>
  );
}

/**
 * Framer "UNIFY DIRECT": Geist 18px brown link + small arrow. Hover: gap 12 -> 6
 * and a 2px brown underline.
 */
export function SourceLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative mt-2 inline-flex w-max max-w-full items-center pb-[7px] text-[17px] leading-[18px] md:text-lg text-pigment-soft after:pointer-events-none after:absolute after:inset-0 after:border-b-[1.5px] after:border-transparent after:transition-colors after:duration-200 hover:text-brand hover:after:border-brand"
    >
      <span className="flex items-center gap-3 transition-[gap] duration-200 group-hover:gap-1.5">
        <span className="min-w-0">{children}</span>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.29" strokeLinecap="round" strokeLinejoin="round" className="mt-1" aria-hidden="true">
          <path d="M 1.27 5.77 L 10.27 5.77 M 5.77 10.27 L 10.27 5.77 L 5.77 1.27" />
        </svg>
      </span>
    </a>
  );
}
