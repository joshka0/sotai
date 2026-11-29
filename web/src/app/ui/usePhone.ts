import { useEffect, useState } from 'react';

/**
 * The phone breakpoint, in step with Tailwind's `md` (768px) that the `max-md:` classes use. It follows the window live,
 * so rotating a phone re-lays-out without a reload. No `matchMedia` (jsdom, SSR) means desktop, the richer layout.
 */
const PHONE_QUERY = '(max-width: 767.98px)';

function matches(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;

  return window.matchMedia(PHONE_QUERY).matches;
}

export function usePhone(): boolean {
  const [phone, setPhone] = useState(matches);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(PHONE_QUERY);
    const sync = () => setPhone(query.matches);
    sync();
    query.addEventListener('change', sync);

    return () => query.removeEventListener('change', sync);
  }, []);

  return phone;
}
