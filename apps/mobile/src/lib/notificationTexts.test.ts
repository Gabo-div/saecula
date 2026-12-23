import i18n from '@/i18n';
import { computeDesired } from './notifications';

const on = { enabled: true, time: '08:00' };

afterAll(() => i18n.changeLanguage('en'));

it("reminders speak the app's language", async () => {
  const texts = async (lang: string) => {
    await i18n.changeLanguage(lang);
    return computeDesired({ streakReminder: on, dailyVerse: on, prayerPrompt: on }, false, null).map((d) => `${d.title} ${d.body}`);
  };
  const [en, es, la] = [await texts('en'), await texts('es'), await texts('la')];
  for (let i = 0; i < 3; i++) expect(new Set([en[i], es[i], la[i]]).size).toBe(3);
  expect(es[1]).toContain('versículo');
});
