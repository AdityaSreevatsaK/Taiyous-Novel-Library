import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/types';
import { THEME_IDS, THEME_OPTIONS, isReaderTheme, nextReaderTheme, themeById } from '../src/lib/themes';
import { readSettings, writeSettings } from '../src/lib/storage';
import { DIALOGUE_STYLES, DIALOGUE_COLOURS } from '../src/lib/dialogue';

describe('eight one-tap reader palettes', () => {
  it('has unique, valid, complete themes and EPUB paper/ink values', () => {
    expect(THEME_IDS).toEqual(['sepia', 'light', 'dark', 'midnight', 'ocean', 'plum', 'night', 'sage']);
    expect(new Set(THEME_IDS).size).toBe(8);
    for (const theme of THEME_OPTIONS) {
      expect(isReaderTheme(theme.id)).toBe(true);
      expect(theme.name.length).toBeGreaterThan(2);
      expect(theme.paper).toMatch(/^#[0-9a-f]{6}$/);
      expect(theme.ink).toMatch(/^#[0-9a-f]{6}$/);
      expect(theme.swatch).toMatch(/^#[0-9a-f]{6}$/);
      expect(themeById(theme.id)).toBe(theme);
    }
    expect(isReaderTheme('jade')).toBe(false);
    expect(themeById('night').paper).toBe('#000000');
    expect(isReaderTheme(null)).toBe(false);
    expect(isReaderTheme('__proto__')).toBe(false);
  });
  it('cycles through all eight choices and returns to original', () => {
    let theme = DEFAULT_SETTINGS.theme;
    const visited = [];
    for (let i = 0; i < THEME_IDS.length; i++) {
      visited.push(theme);
      theme = nextReaderTheme(theme);
    }
    expect(theme).toBe(DEFAULT_SETTINGS.theme);
    expect(visited).toEqual(THEME_IDS);
  });
});

describe('persisted settings retain new themes without changing other preferences', () => {
  let values: Map<string, string>;
  beforeEach(() => {
    values = new Map([
      ['taiyou.sepia-default-applied.v0.3.0', 'yes'],
      ['taiyou.full-width-default-applied.v0.4.0', 'yes'],
      ['taiyou.full-width-explicit-v0.6.0', 'yes'],
    ]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it.each(THEME_IDS)('persists %s after a fresh read', theme => {
    const settings = { ...DEFAULT_SETTINGS, theme, fontSize: 130, lineHeight: 1.85 };
    writeSettings(settings);
    expect(readSettings()).toEqual(settings);
  });
  it.each(DIALOGUE_STYLES)('persists dialogue appearance %s without changing other settings', dialogueStyle => {
    const settings = { ...DEFAULT_SETTINGS, theme: 'night' as const, dialogueStyle, fontSize: 130 };
    writeSettings(settings);
    expect(readSettings()).toEqual(settings);
  });
  it('uses the dialogue default for legacy and invalid preferences', () => {
    values.set('folio.reader-settings.v1', JSON.stringify({ fontSize: 130, dialogueStyle: 'invalid' }));
    expect(readSettings().dialogueStyle).toBe('both');
    expect(readSettings().fontSize).toBe(130);
  });
  it('rejects corrupted theme settings safely', () => {
    values.set('folio.reader-settings.v1', JSON.stringify({ theme: 'invalid', fontSize: 115, readingWidth: 0 }));
    expect(readSettings().theme).toBe('sepia');
  });
  it('preserves the historical default without overwriting a deliberate choice', () => {
    expect(readSettings().theme).toBe('sepia');
    writeSettings({ ...DEFAULT_SETTINGS, theme: 'midnight' });
    expect(readSettings().theme).toBe('midnight');
  });
});

// WCAG 2.2 relative luminance and contrast, including short CSS hex colours.
function luminance(hex: string): number {
  const raw = hex.slice(1);
  const rgb = raw.length === 3 ? raw.split('').map(c => c + c).join('') : raw;
  const channels = [0, 2, 4].map(i => parseInt(rgb.slice(i, i + 2), 16) / 255)
    .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe('semantic theme accessibility and documentation', () => {
  it('meets AA normal-text contrast for reader and swatch tokens', () => {
    for (const theme of THEME_OPTIONS) {
      for (const [fg, bg] of [[theme.ink, theme.paper], [theme.muted, theme.paper], [theme.foreground, theme.swatch], [DIALOGUE_COLOURS[theme.id], theme.paper]]) {
        expect(contrast(fg, bg), theme.id + ': ' + fg + ' on ' + bg).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it('meets AA for primary and secondary text on shared palette surfaces', () => {
    const css = readFileSync(new URL('../src/theme-palettes.css', import.meta.url), 'utf8');
    for (const id of THEME_IDS) {
      const block = css.match(new RegExp('\\.theme-' + id + '\\s*\\{([^}]+)\\}'))?.[1];
      expect(block, id).toBeTruthy();
      const tokens = Object.fromEntries(Array.from(block!.matchAll(/--([\w-]+):\s*(#[\da-f]{3,6})(?=[;\s}])/gi), m => [m[1], m[2]]));
      for (const fg of ['text', 'subtext']) {
        for (const bg of ['bg', 'surface', 'pale', 'surface-soft', 'reader-paper']) {
          expect(tokens[fg], id + ': ' + fg).toBeTruthy();
          expect(tokens[bg], id + ': ' + bg).toBeTruthy();
          expect(contrast(tokens[fg], tokens[bg]), id + ': ' + fg + ' on ' + bg).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(contrast(tokens['accent-ink'], tokens.accent), id + ': accent text').toBeGreaterThanOrEqual(4.5);
    }
  });
  it('keeps README and the UX contract aligned with stored theme IDs', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const ux = readFileSync(new URL('../docs/UX_BEHAVIOUR_CONTRACT.md', import.meta.url), 'utf8');
    const row = readme.split('\n').find(line => line.startsWith('- **Reading:**'));
    expect(row).toBeTruthy();
    const documented = ux.split('### Themes and typography')[1].split('The app must preserve')[0];
    const ids = Array.from(documented.matchAll(/\| `([a-z]+)` \|/g), m => m[1]);
    expect(ids).toEqual(THEME_IDS);
    for (const theme of THEME_OPTIONS) expect(row).toContain(theme.name);
  });
});
