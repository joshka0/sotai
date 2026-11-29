// Spike (malleable UI): the guided tour's highlight. One ring that travels from one step's control to the next,
// so the person sees where the next step is. The view names the control by its selector (`target`); this element
// measures it and follows it every frame while it is on the page, so a row added above the control, a scroll or a
// resize moves the ring with it. It never takes a click, focus or a screen reader's attention: the control does.
// Durations and easing come from the motion scale (`web/src/theme/motion.css`); with reduced motion the ring jumps.
import { Schema } from 'effect';
import { CustomElement } from 'foldkit';

export const SPOTLIGHT_TAG = 'sotai-tour-spotlight';

/** The view's binding: `target` is the CSS selector of the current step's control (`highlightSelector`). */
export const Spotlight = CustomElement.define({ tag: SPOTLIGHT_TAG, properties: { target: Schema.String }, events: {} });

class TourSpotlight extends HTMLElement {
  private selector = '';

  private frame = 0;

  private box = '';

  connectedCallback(): void {
    this.setAttribute('aria-hidden', 'true');
    this.arrive();
    this.follow();
  }

  disconnectedCallback(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.box = '';
  }

  set target(selector: string) {
    if (selector === this.selector) return;
    const moved = this.selector !== '';
    this.selector = selector;

    if (moved && this.isConnected) this.arrive();
  }

  /** Plays the settle once on the new control: the attribute goes off and on with a style read between. */
  private arrive(): void {
    this.removeAttribute('data-arrived');
    void this.offsetWidth;
    this.setAttribute('data-arrived', '');
  }

  private readonly follow = (): void => {
    this.place();
    this.frame = requestAnimationFrame(this.follow);
  };

  private place(): void {
    const rect = this.selector ? document.querySelector(this.selector)?.getBoundingClientRect() : undefined;
    const shown = rect !== undefined && rect.width > 0 && rect.height > 0
      && rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth;

    this.hidden = !shown;

    if (!shown) return;
    const box = `${rect.left},${rect.top},${rect.width},${rect.height}`;

    if (box === this.box) return;
    this.style.translate = `${rect.left}px ${rect.top}px`;
    this.style.width = `${rect.width}px`;
    this.style.height = `${rect.height}px`;
    // The first box is placed without travel; from then on the ring moves (`data-placed` turns the transition on).
    if (!this.box) requestAnimationFrame(() => this.setAttribute('data-placed', ''));
    this.box = box;
  }
}

if (!customElements.get(SPOTLIGHT_TAG)) customElements.define(SPOTLIGHT_TAG, TourSpotlight);
