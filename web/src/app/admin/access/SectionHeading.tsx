/** A section label with its count: "PEOPLE · 6". The count sits beside the heading, so the heading's name stays the title. */
export function SectionHeading({ title, count }: { title: string; count?: number }) {
  return (
    <div className="flex items-baseline gap-1.5 text-small font-semibold uppercase tracking-wider text-muted">
      <h2>{title}</h2>
      {count !== undefined && <span>· {count}</span>}
    </div>
  );
}
