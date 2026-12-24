const mockDisk = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (key: string) => mockDisk.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockDisk.set(key, value),
}));

const settle = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

// The store as a new launch of the app finds it.
async function launch() {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded again after the reset
  const { useOnboardingStore } = require('./onboardingStore') as typeof import('./onboardingStore');
  const atStart = useOnboardingStore.getState().seen;
  await settle();
  return { atStart, store: useOnboardingStore };
}

beforeEach(() => mockDisk.clear());

it('waits for the storage before it says whether to show the onboarding', async () => {
  const { atStart, store } = await launch();
  expect(atStart).toBeNull();
  expect(store.getState().seen).toBe(false);
});

it('is shown once', async () => {
  const { store } = await launch();
  store.getState().finish();
  await settle();
  expect((await launch()).store.getState().seen).toBe(true);
});

it('does not keep the app shut when the storage cannot be read', async () => {
  mockDisk.set('saecula-onboarding', 'not json');
  expect((await launch()).store.getState().seen).toBe(false);
});
