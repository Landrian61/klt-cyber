import { describe, expect, it } from 'vitest';
import {
  APP_MENU_ITEMS,
  APP_MENU_LABEL,
  APP_TABS,
  appTabLabel,
} from '../appShell';

describe('APP_TABS (spec 0035, AC-1)', () => {
  it('is the five SRS tabs, in order', () => {
    expect(APP_TABS.map((tab) => tab.label)).toEqual([
      'Home',
      'Radio',
      'Give',
      'Updates',
      'Community',
    ]);
  });

  it('has no More tab', () => {
    expect(APP_TABS.some((tab) => /more/i.test(tab.label))).toBe(false);
  });

  it('has unique keys', () => {
    expect(new Set(APP_TABS.map((tab) => tab.key)).size).toBe(APP_TABS.length);
  });

  it('labels a tab for the top bar', () => {
    expect(appTabLabel('community')).toBe('Community');
    expect(appTabLabel('giving')).toBe('Give');
  });
});

describe('APP_MENU_ITEMS (spec 0035, AC-5, AC-6, AC-7)', () => {
  it('is the four SRS items, in order', () => {
    expect(APP_MENU_ITEMS.map((item) => item.label)).toEqual([
      'Events & Programs',
      'Tower of Faith',
      'Library',
      'Help & Support',
    ]);
  });

  it('gives every item a route, so nothing leads nowhere', () => {
    for (const item of APP_MENU_ITEMS) {
      expect(item.route).toMatch(/^\/[a-z]/);
    }
  });

  it('opens the screens the spec names', () => {
    expect(Object.fromEntries(APP_MENU_ITEMS.map((i) => [i.key, i.route]))).toEqual({
      events: '/events',
      tower: '/tower',
      library: '/library',
      help: '/settings/help',
    });
  });

  it('leaves out every item the SRS removed for Phase 01', () => {
    const labels = APP_MENU_ITEMS.map((item) => item.label.toLowerCase()).join(' ');
    for (const removed of ['admin', 'booking', 'inquir', 'procure', 'appointment', 'media']) {
      expect(labels).not.toContain(removed);
    }
  });

  it('names the button for screen readers', () => {
    expect(APP_MENU_LABEL).toBe('Menu');
  });
});
