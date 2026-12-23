import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const css = readFileSync(resolve(__dirname, '../src/styles/tokens.css'), 'utf8');

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** The declarations of the block whose selector contains `selector`. */
function themeVars(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  expect(start, `${selector} block`).toBeGreaterThan(-1);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  const vars: Record<string, string> = {};
  for (const m of css.slice(open + 1, close).matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{3,6})\b/g)) vars[m[1]] = m[2];
  return vars;
}

const THEMES = {
  paper: ':root[data-theme="retro"]',
  light: ':root[data-theme="light"]',
  dark: ':root[data-theme="dark"]',
  'system (dark)': '@media (prefers-color-scheme: dark)'
};

// [foreground, background, minimum ratio]. 4.5:1 is WCAG AA for body text.
const PAIRS: [string, string, number][] = [
  ['text', 'bg', 7],
  ['text', 'surface', 7],
  ['text', 'raised', 7],
  ['text-2', 'bg', 4.5],
  ['text-2', 'surface', 4.5],
  ['text-2', 'raised', 4.5],
  ['text-3', 'bg', 4.5],
  ['text-3', 'surface', 4.5],
  ['accent-text', 'bg', 4.5],
  ['accent-text', 'surface', 4.5],
  ['on-accent', 'accent', 4.5],
  ['on-accent', 'accent-hover', 4.5],
  ['bad', 'surface', 4.5],
  ['good', 'surface', 4.5],
  ['toast-text', 'toast-bg', 7],
  ['toast-action', 'toast-bg', 4.5]
];

describe('theme contrast', () => {
  for (const [name, selector] of Object.entries(THEMES)) {
    describe(name, () => {
      const vars = themeVars(selector);
      for (const [fg, bg, min] of PAIRS) {
        it(`${fg} on ${bg} is at least ${min}:1`, () => {
          expect(vars[fg], `--${fg}`).toBeDefined();
          expect(vars[bg], `--${bg}`).toBeDefined();
          expect(contrast(vars[fg], vars[bg])).toBeGreaterThanOrEqual(min);
        });
      }
    });
  }

  it('paper is the default when no theme is set', () => {
    expect(css).toMatch(/:root,\s*:root\[data-theme="retro"\]/);
  });

  it('the system theme follows the OS and matches the dark theme', () => {
    expect(themeVars('@media (prefers-color-scheme: dark)')).toEqual(themeVars(':root[data-theme="dark"]'));
  });
});
