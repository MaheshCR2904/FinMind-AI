import { describe, expect, it, vi } from 'vitest';
import {
  attachInteractiveHover,
  createSafeSplitHeading,
  prefersReducedMotion,
  registerGsapPlugins,
} from '../utils/gsapAnimations';

describe('GSAP Animation Utilities', () => {
  it('registers GSAP plugins safely without throwing', () => {
    expect(() => registerGsapPlugins()).not.toThrow();
  });

  it('respects prefers-reduced-motion media query', () => {
    const original = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: true,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    expect(prefersReducedMotion()).toBe(true);
    window.matchMedia = original;
  });

  it('splits heading with SplitType and cleanly reverts on cleanup', () => {
    const el = document.createElement('h1');
    el.textContent = 'Take Control';
    document.body.appendChild(el);

    const split = createSafeSplitHeading(el);
    expect(split).not.toBeNull();
    expect(split.chars.length).toBeGreaterThan(0);

    split.revert();
    expect(el.textContent).toBe('Take Control');
    document.body.removeChild(el);
  });

  it('attaches and cleans up interactive hover listeners', () => {
    const btn = document.createElement('button');
    const removeSpy = vi.spyOn(btn, 'removeEventListener');
    const cleanup = attachInteractiveHover([btn]);
    cleanup();
    expect(removeSpy).toHaveBeenCalledTimes(2);
  });
});
