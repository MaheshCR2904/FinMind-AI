import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import SplitType from 'split-type';

let registered = false;

export function registerGsapPlugins() {
  if (!registered && typeof window !== 'undefined') {
    gsap.registerPlugin(ScrollTrigger);
    registered = true;
  }
}

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Splits a heading element with SplitType into words and characters
 * while keeping cleanup safe for React StrictMode.
 */
export function createSafeSplitHeading(element) {
  if (!element) return null;
  const fullText = element.textContent?.trim() || '';
  if (fullText && !element.getAttribute('aria-label')) {
    element.setAttribute('aria-label', fullText);
  }

  const split = new SplitType(element, {
    types: 'words,chars',
    tagName: 'span',
  });

  // Prevent mid-word wrapping while allowing clean char clipping and screen-reader clarity
  if (split.words) {
    split.words.forEach((word) => {
      word.style.display = 'inline-block';
      word.style.overflow = 'hidden';
      word.style.verticalAlign = 'top';
      word.setAttribute('aria-hidden', 'true');
    });
  }

  if (split.chars) {
    split.chars.forEach((char) => {
      char.style.display = 'inline-block';
      char.style.willChange = 'transform, opacity';
    });
  }

  return split;
}

/**
 * Attaches lightweight GSAP hover micro-interactions to buttons/nav links
 * and returns a cleanup function.
 */
export function attachInteractiveHover(elements, options = {}) {
  if (!elements || elements.length === 0 || prefersReducedMotion()) {
    return () => {};
  }

  const { scale = 1.03, y = -2, duration = 0.25 } = options;
  const cleanups = [];

  elements.forEach((el) => {
    const onEnter = () => {
      gsap.to(el, {
        scale,
        y,
        duration,
        ease: 'power3.out',
        overwrite: 'auto',
      });
    };

    const onLeave = () => {
      gsap.to(el, {
        scale: 1,
        y: 0,
        duration: duration + 0.05,
        ease: 'power3.out',
        overwrite: 'auto',
      });
    };

    el.addEventListener('mouseenter', onEnter);
    el.addEventListener('mouseleave', onLeave);

    cleanups.push(() => {
      el.removeEventListener('mouseenter', onEnter);
      el.removeEventListener('mouseleave', onLeave);
      gsap.set(el, { clearProps: 'transform' });
    });
  });

  return () => cleanups.forEach((fn) => fn());
}

export { gsap, ScrollTrigger };
