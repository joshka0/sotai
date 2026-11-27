import { useEffect, useState } from 'react';
import { getColorScheme, subscribeColorScheme, type ColorScheme } from './colorScheme';

/** React hook mirroring the current color scheme, updated live on change. */
export function useColorScheme(): ColorScheme {
  const [scheme, setScheme] = useState<ColorScheme>(getColorScheme);
  useEffect(() => subscribeColorScheme(setScheme), []);

  return scheme;
}
