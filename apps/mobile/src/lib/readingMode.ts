// Distance (px) to scroll in one direction before the chrome flips. Large enough
// that small nudges don't toggle it.
const THRESHOLD = 72;
// Above this offset the text is at its top, where the chrome always shows.
const TOP = 24;
// Hiding the header gives its height to the text. With less than this to scroll,
// the text could end up fitting the screen, with no way to scroll the header back.
const MIN_RANGE = 240;
// How long the list takes to settle in its new size.
const SETTLE_MS = 400;

// Decides when a reader hides its chrome so the text takes over the screen:
// scrolling down hides it, scrolling up or reaching the top brings it back.
// `range` is how far the whole text scrolls.
export function readingMode(onChange: (hidden: boolean) => void) {
  let hidden = false;
  let lastY = 0;
  let run = 0; // signed distance since the last flip or turn
  let dragging = false;
  let settledAt = 0;

  const set = (next: boolean) => {
    run = 0;
    if (next === hidden) return;
    hidden = next;
    settledAt = Date.now() + SETTLE_MS;
    onChange(next);
  };

  const scroll = (y: number, range: number) => {
    const dy = y - lastY;
    lastY = y;
    if (y < TOP) {
      run = 0;
      if (!dragging) set(false);
      return;
    }
    const settling = Date.now() < settledAt;
    if (settling || dy * run < 0) run = 0;
    if (settling) return;
    run += dy;
    // Resizing the list under a finger moves the text against it, and a flick ends
    // up thrown the other way.
    if (dragging) return;
    if (run < -THRESHOLD) set(false);
    else if (run > THRESHOLD && range > MIN_RANGE) set(true);
  };

  // Back with its chrome, the text where it was. Does not call `onChange`.
  const show = () => {
    hidden = false;
    run = 0;
    dragging = false;
  };

  return {
    scroll,
    beginDrag: () => {
      dragging = true;
    },
    endDrag: (y: number, range: number) => {
      dragging = false;
      scroll(y, range);
    },
    show,
    // Another text, at its top.
    reset: () => {
      lastY = 0;
      show();
    },
  };
}
