/**
 * Hides keydown from Foldkit's handlers during an IME composition: Foldkit's key handlers cannot see `isComposing`,
 * so Enter and the arrow keys that belong to the input method would act on the view. Listens in the capture phase,
 * which runs before the element's own handler. The listener lives and dies with the element.
 */
export const guardComposition = (element: Element): void => {
  element.addEventListener('keydown', event => {
    if (event instanceof KeyboardEvent && (event.isComposing || event.keyCode === 229)) event.stopImmediatePropagation();
  }, { capture: true });
};
