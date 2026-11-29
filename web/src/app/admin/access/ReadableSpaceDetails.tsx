import { Download, Settings } from 'lucide-react';
import { Link } from 'react-router';

/** A link that reads as an action: a small filled, edged button face. */
const action = 'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border border-edge-control bg-[var(--kit-secondary)] px-2.5 text-small font-medium text-foreground hover:bg-[var(--kit-secondary-hover)]';

/** A space's own actions: open its settings, download it as a ZIP. */
export function ReadableSpaceDetails({ space }: { space: string }) {
  return <div className="flex gap-1.5">
    <Link to={`/s/${space}/settings`} className={action}><Settings size={13} aria-hidden />Space settings</Link>
    <a href={`/api/admin/spaces/${encodeURIComponent(space)}/export.zip`} className={action}><Download size={13} aria-hidden />Download ZIP</a>
  </div>;
}
