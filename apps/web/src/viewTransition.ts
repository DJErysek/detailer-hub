// Smooth animations between two states of the screen, using the browser's
// View Transitions API: the browser takes a picture of the old screen, we
// change the page, it takes a picture of the new one and animates between
// them. The animations themselves are plain CSS (index.css, "View transitions").
//
//   kind "tab"  – changing tabs: the page slides left or right
//   kind "list" – the job list changes: removed jobs fade out, the rest move
//                 to their new places, new ones fade in
//
// Browsers without the API, and people who turned on "reduce motion" in their
// system, simply get the change without animation.
export type TransitionKind = "tab" | "list";

export function animateChange(kind: TransitionKind, update: () => void | Promise<void>, direction?: "forward" | "back") {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduceMotion) {
    void update();
    return;
  }
  // The CSS looks at these attributes to pick the right animation.
  const root = document.documentElement;
  root.dataset.vt = kind;
  if (direction) root.dataset.vtDir = direction;
  const transition = document.startViewTransition(update);
  // A new animation that starts before this one ends skips this one – that's fine.
  transition.ready.catch(() => {});
  transition.finished.finally(() => {
    // Another animation may have started meanwhile – leave its attributes alone.
    if (root.dataset.vt === kind) {
      delete root.dataset.vt;
      delete root.dataset.vtDir;
    }
  });
}
