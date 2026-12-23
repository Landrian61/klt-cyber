/**
 * The mobile app's shell (SRS §4.6.1, spec 0035): the five tabs and the
 * top-bar menu. Kept here rather than in the app so the guard test below can
 * pin them to the SRS: the mobile app has no unit test runner, and a tile
 * that is locked or leads nowhere is exactly what M1-02 forbids.
 */

export type AppTabKey = 'home' | 'radio' | 'giving' | 'updates' | 'community';

export interface AppTab {
  key: AppTabKey;
  label: string;
}

/** The tab bar, in order (M1-01, AC-1). */
export const APP_TABS: readonly AppTab[] = [
  { key: 'home', label: 'Home' },
  { key: 'radio', label: 'Radio' },
  { key: 'giving', label: 'Give' },
  { key: 'updates', label: 'Updates' },
  { key: 'community', label: 'Community' },
];

export type AppMenuKey = 'events' | 'tower' | 'library' | 'help';

export interface AppMenuItem {
  key: AppMenuKey;
  label: string;
  /** The app route the item opens. Every item has one (M1-02, AC-7). */
  route: string;
}

/**
 * The top-bar menu, in order (AC-5, AC-6). "Events & Programs" opens the
 * Events screen, which already links on to programs and past events.
 */
export const APP_MENU_ITEMS: readonly AppMenuItem[] = [
  { key: 'events', label: 'Events & Programs', route: '/events' },
  { key: 'tower', label: 'Tower of Faith', route: '/tower' },
  { key: 'library', label: 'Library', route: '/library' },
  { key: 'help', label: 'Help & Support', route: '/settings/help' },
];

/** Spoken label of the top-bar menu button. */
export const APP_MENU_LABEL = 'Menu';

/** The tab's label, for the top bar's title. */
export function appTabLabel(key: AppTabKey): string {
  return APP_TABS.find((tab) => tab.key === key)?.label ?? 'Home';
}
