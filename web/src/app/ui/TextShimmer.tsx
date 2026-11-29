/**
 * Text with a light sweeping across it, for something in progress ("Reasoning…", a running tool). The text is drawn
 * once for reading and once more, inert and hidden from assistive technology, as the moving highlight on top.
 * Under `prefers-reduced-motion: reduce` the highlight is not drawn (theme/kit.css).
 */
export function TextShimmer({ children }: { children: string }) {
  return (
    <span className="kit-shimmer">
      {children}
      <span className="kit-shimmer__glint" aria-hidden="true" inert>
        {children}
      </span>
    </span>
  );
}
