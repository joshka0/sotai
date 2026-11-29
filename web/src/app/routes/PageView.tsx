import { PageContent } from './PageContent';
import { NotFound } from './NotFound';

/** `/s/:space/p/:id` — the route param supplies the id directly. */
export function PageView({ id, space }: { id: string; space: string }) {
  if (!id) return <NotFound />;

  return <PageContent id={id} space={space} />;
}
