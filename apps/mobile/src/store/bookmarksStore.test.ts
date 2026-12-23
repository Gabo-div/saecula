import { fetchSavedVerses, saveVerse, setHighlight } from '@/api/client';
import { useAuthStore } from './authStore';
import { useBookmarksStore } from './bookmarksStore';

jest.mock('@/api/client', () => ({
  fetchSavedVerses: jest.fn(),
  saveVerse: jest.fn(),
  setHighlight: jest.fn().mockResolvedValue(undefined),
}));

const user = { id: '1', email: 'a@b.c', email_verified: true, role: 'user' } as const;
const row = (over = {}) => ({
  id: '1', entity_id: 'JHN.3.16', reference: 'Juan 3:16', verse_text: 'Porque tanto amó',
  highlight_color: '#F5D063', note: null, created_at: '1', updated_at: '1', ...over,
});
const store = () => useBookmarksStore.getState();

beforeEach(() => {
  jest.clearAllMocks();
  store().clear();
  useAuthStore.getState().setSession('abc', '2999-01-01T00:00:00Z', user);
  (saveVerse as jest.Mock).mockImplementation(async (p) => row(p));
});

it('highlighting a verse saves its reference and text with it', async () => {
  await store().toggleHighlight('JHN.3.16', 'Juan 3:16', 'Porque tanto amó', '#F5D063');
  expect(saveVerse).toHaveBeenCalledWith({
    entity_id: 'JHN.3.16', reference: 'Juan 3:16', verse_text: 'Porque tanto amó', highlight_color: '#F5D063',
  });
  expect(store().highlightByEntity).toEqual({ 'JHN.3.16': '#F5D063' });
});

it('a note saves its verse too', async () => {
  await store().updateNote('JHN.3.16', 'Juan 3:16', 'Porque tanto amó', 'mi nota');
  expect(saveVerse).toHaveBeenCalledWith({
    entity_id: 'JHN.3.16', reference: 'Juan 3:16', verse_text: 'Porque tanto amó', note: 'mi nota',
  });
  expect(store().singleByEntity['JHN.3.16'].note).toBe('mi nota');
});

it('tapping the same color again clears it', async () => {
  (fetchSavedVerses as jest.Mock).mockResolvedValue({ verses: [row()] });
  await store().load();
  await store().toggleHighlight('JHN.3.16', 'Juan 3:16', 'Porque tanto amó', '#F5D063');
  expect(setHighlight).toHaveBeenCalledWith('JHN.3.16', null);
  expect(saveVerse).not.toHaveBeenCalled();
  expect(store().highlightByEntity).toEqual({});
});

it("a list that arrives after signing out is not kept for the next user", async () => {
  let arrive!: (v: unknown) => void;
  (fetchSavedVerses as jest.Mock).mockReturnValue(new Promise((r) => (arrive = r)));
  const loading = store().load();
  useAuthStore.getState().logout();
  arrive({ verses: [row()] });
  await loading;
  expect(store().verses).toEqual([]);
});
