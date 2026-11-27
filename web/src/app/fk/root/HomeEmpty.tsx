import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { NoSpace } from '../../onboarding/NoSpace';
import { Onboarding } from '../../onboarding/Onboarding';
import '../../i18n/register';

/**
 * `/` when the space list is empty: the welcome wizard on the first run, `NoSpace` after it. The native root screen
 * loads the list and redirects when it holds a space; this island only reads the same cache entry (`enabled: false`
 * makes no request), so the two always agree on what is empty.
 * STOPGAP: removed when `Onboarding` and `NoSpace` become native.
 */
export function HomeEmpty() {
  const { data } = useQuery({ queryKey: ['spaces'], queryFn: api.listSpaces, enabled: false });

  if (!data || data.spaces.length > 0) return null;

  return data.firstRun ? <Onboarding /> : <NoSpace />;
}
