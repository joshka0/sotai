import { getColorScheme, subscribeColorScheme } from '../colorScheme';

export function createBoardCanvasTheme(canvas: HTMLCanvasElement, changed: () => void) {
  const previous = canvas.style.filter;
  let scheme = getColorScheme();
  const apply = () => { canvas.style.filter = scheme === 'dark' ? 'invert(93%) hue-rotate(180deg)' : previous; };

  apply();

  const unsubscribe = subscribeColorScheme(next => {
    if (next === scheme) return;
    scheme = next;
    apply();
    changed();
  });

  return {
    current: () => scheme,
    close() { unsubscribe(); canvas.style.filter = previous; },
  };
}
