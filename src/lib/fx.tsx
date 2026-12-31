import React, { useEffect } from 'react';

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Adds `.in` to every `.rv` inside the root once it enters the viewport (once).
export const useReveal = (root: React.RefObject<HTMLElement | null>, ready = true) => {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const targets = el.querySelectorAll('.rv');
    if (reducedMotion() || !('IntersectionObserver' in window)) {
      targets.forEach((n) => n.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            io.unobserve(e.target);
          }
        }),
      { rootMargin: '0px 0px 120px 0px' } // starts just before the block shows, so scrolling never meets a blank
    );
    targets.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [root, ready]);
};
