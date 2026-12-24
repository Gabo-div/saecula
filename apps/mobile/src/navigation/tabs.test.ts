import { TABS, litTab } from './tabs';

it('lights the tab that is open', () => {
  for (const tab of TABS) expect(litTab(tab)).toBe(tab);
});

it('keeps Home lit in the screens opened from it', () => {
  for (const screen of ['Prayers', 'Ask', 'Profile', 'Streak'] as const) {
    expect(litTab(screen)).toBe('Home');
  }
});

it('lights nothing while sharing, which opens from a reader', () => {
  expect(litTab('Share')).toBeNull();
});
