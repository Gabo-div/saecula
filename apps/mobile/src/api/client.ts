import axios, { AxiosError } from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { todayLocalISO } from '@saecula/shared/src/lib/dates';
import { useAuthStore } from '@/store/authStore';
import { useLanguageStore } from '@/store/languageStore';
import { useReaderStore } from '@/store/readerStore';
import type {
  Account,
  ActivityType,
  AnswerReport,
  ApiKeysResponse,
  ApiKeyUsageResponse,
  AuthResponse,
  BackgroundResponse,
  BooksResponse,
  CalendarDayResponse,
  CalendarYearResponse,
  BibleSearchResponse,
  CatechismListResponse,
  CatechismSearchResponse,
  ChapterResponse,
  DailyReadingsResponse,
  DailyVerseResponse,
  SavedVersesResponse,
  SavedVerse,
  SaintsListResponse,
  SaintsListParams,
  SaintRomcalIdsResponse,
  RelatedResponse,
  RegisterResponse,
  SaintDetail,
  CreatedApiKey,
  CreateBookmarkGroupRequest,
  StreakHistoryResponse,
  StreakResponse,
  TimelineResponse,
  TranslationsResponse,
  UserPreferences,
} from '@/types/api';

export { todayLocalISO };

// Backend URL comes from .env (EXPO_PUBLIC_API_URL — Expo loads .env files
// natively and inlines EXPO_PUBLIC_* at bundle time). Default: localhost.
// On a physical device localhost is the phone itself — set your machine's
// LAN IP in .env. Changing .env requires restarting `expo start`.
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL;

if (__DEV__) {
  console.log(`[api] base URL: ${API_BASE_URL} `);
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

// Dev-only request/response logging: every call prints its final URL and
// outcome, so "Connection failed" always has a traceable cause in the
// Metro/browser console.
if (__DEV__) {
  api.interceptors.request.use((config) => {
    const method = (config.method ?? 'get').toUpperCase();
    console.log(`[api] → ${method} ${config.baseURL}${config.url}`);
    return config;
  });
  api.interceptors.response.use(
    (response) => {
      const method = (response.config.method ?? 'get').toUpperCase();
      console.log(`[api] ← ${response.status} ${method} ${response.config.url}`);
      return response;
    },
    (error: AxiosError) => {
      const cfg = error.config;
      const method = (cfg?.method ?? 'get').toUpperCase();
      const target = `${cfg?.baseURL ?? ''}${cfg?.url ?? ''}`;
      if (error.response) {
        console.log(
          `[api] ← ${error.response.status} ${method} ${target}`,
          JSON.stringify(error.response.data),
        );
      } else {
        // No HTTP response at all: DNS/route/firewall/CORS/timeout.
        console.log(`[api] ✕ ${method} ${target} — ${error.code ?? 'NO_RESPONSE'}: ${error.message}`);
      }
      return Promise.reject(error);
    },
  );
}

// Attach the Bearer token to every outgoing request when a session exists.
api.interceptors.request.use((config) => {
  const { token } = useAuthStore.getState();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// A 401 means the token expired or was revoked — drop the local session so
// the UI falls back to the login screen.
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout();
    }
    return Promise.reject(error);
  },
);

// ---------------------------------------------------------------------------
// Typed endpoint wrappers
// ---------------------------------------------------------------------------

export async function register(email: string, password: string): Promise<RegisterResponse> {
  const { data } = await api.post<RegisterResponse>('/auth/register', { email, password });
  return data;
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
  useAuthStore.getState().setSession(data.token, data.expires_at, data.user);
  return data;
}

export async function loginWithGoogle(idToken: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/google', { id_token: idToken });
  useAuthStore.getState().setSession(data.token, data.expires_at, data.user);
  return data;
}

export async function fetchAccount(): Promise<Account> {
  const { data } = await api.get<Account>('/api/account');
  return data;
}

// What shows that whoever deletes the account is its owner.
export type AccountProof = { password: string } | { google_id_token: string };

export async function deleteAccount(proof: AccountProof): Promise<void> {
  await api.delete('/api/account', { data: proof });
}

const fromThisApp = () => ({ platform: Platform.OS, app_version: Constants.expoConfig?.version ?? '' });

export async function sendFeedback(message: string): Promise<void> {
  await api.post('/api/feedback', { message, ...fromThisApp() });
}

export async function reportAnswer(report: AnswerReport): Promise<void> {
  await api.post('/api/feedback', { ...report, ...fromThisApp() });
}

export async function requestVerifyCode(email: string): Promise<void> {
  await api.post('/auth/verify/request', { email });
}

export async function confirmVerifyCode(email: string, code: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/verify/confirm', { email, code });
  useAuthStore.getState().setSession(data.token, data.expires_at, data.user);
  return data;
}

export async function forgotPassword(email: string): Promise<void> {
  await api.post('/auth/password/forgot', { email });
}

export async function resetPassword(email: string, code: string, newPassword: string): Promise<void> {
  await api.post('/auth/password/reset', { email, code, new_password: newPassword });
}

export async function fetchTimeline(startYear: number, endYear: number): Promise<TimelineResponse> {
  const { language } = useLanguageStore.getState();
  const { translationId } = useReaderStore.getState();

  const { data } = await api.get<TimelineResponse>('/api/timeline', {
    params: {
      start_year: startYear,
      end_year: endYear,
      lang: language,
      ...(translationId ? { translation: translationId } : {}),
    },
  });
  return data;
}

// --- Bible ------------------------------------------------------------------

function bibleParams(): Record<string, string> {
  const { language } = useLanguageStore.getState();
  const { translationId } = useReaderStore.getState();
  return {
    lang: language,
    ...(translationId ? { translation: translationId } : {}),
  };
}


export async function fetchBooks(): Promise<BooksResponse> {
  const { data } = await api.get<BooksResponse>('/api/bible/books', {
    params: bibleParams(),
  });
  return data;
}

// The text of a chapter does not change while the app is open. Keeping the
// request itself lets the reader ask for the next chapter ahead of time.
const chapters = new Map<string, Promise<ChapterResponse>>();

function keepChapter(key: string, ask: () => Promise<ChapterResponse>): Promise<ChapterResponse> {
  let request = chapters.get(key);
  if (!request) {
    request = ask();
    chapters.set(key, request);
    request.catch(() => chapters.delete(key));
  }
  return request;
}

export function fetchChapter(bookCode: string, chapter: number): Promise<ChapterResponse> {
  const params = bibleParams();
  return keepChapter([bookCode, chapter, params.lang, params.translation].join('.'), () =>
    api
      .get<ChapterResponse>(`/api/bible/${encodeURIComponent(bookCode)}/${chapter}`, { params })
      .then((res) => res.data),
  );
}

// fetchVerseChapter loads the chapter where the open edition prints a verse, which
// can be another than the one in its id.
export function fetchVerseChapter(entityId: string): Promise<ChapterResponse> {
  const params = bibleParams();
  const [bookCode, chapter] = entityId.split('.');
  return keepChapter([entityId, params.lang, params.translation].join('.'), async () => {
    const { data } = await api.get<ChapterResponse>(`/api/bible/${encodeURIComponent(bookCode)}/${chapter}`, {
      params: { ...params, verse: entityId },
    });
    return keepChapter([bookCode, data.chapter, params.lang, params.translation].join('.'), async () => data);
  });
}

export async function fetchTranslations(): Promise<TranslationsResponse> {
  const { data } = await api.get<TranslationsResponse>('/api/bible/translations');
  return data;
}

// fetchDailyVerse loads the verse of the day for a date (ISO YYYY-MM-DD),
// defaulting to today when omitted — mirrors fetchDailyReadings's shape.
export async function fetchDailyVerse(date?: string): Promise<DailyVerseResponse> {
  const { data } = await api.get<DailyVerseResponse>('/api/bible/daily', {
    params: { ...bibleParams(), date: date ?? todayLocalISO() },
  });
  return data;
}

// --- Daily readings ---------------------------------------------------------

// fetchDailyReadings loads the Mass readings for a date (ISO YYYY-MM-DD),
// defaulting to today when omitted. Reuses bibleParams so a pinned
// translation and the UI language flow through identically.
export async function fetchDailyReadings(date?: string): Promise<DailyReadingsResponse> {
  const path = date ? `/api/readings/${date}` : `/api/readings/${todayLocalISO()}`;
  const { data } = await api.get<DailyReadingsResponse>(path, { params: bibleParams() });
  return data;
}

// --- Images ------------------------------------------------------------------

export async function fetchBackground(): Promise<BackgroundResponse> {
  const { data } = await api.get<BackgroundResponse>('/api/images/background');
  return data;
}

// --- Liturgical calendar ----------------------------------------------------

// A gregorian year's calendar never changes, so cache it per year+language.
// The santoral and celebrations screens both flip through months of the same
// year and read the same payload — this keeps them to one request each.
const calendarYearCache = new Map<string, CalendarYearResponse>();

// fetchCalendarYear loads the whole General Roman calendar for a gregorian
// year; the santoral and celebrations screens filter it client-side.
export async function fetchCalendarYear(year: number): Promise<CalendarYearResponse> {
  const lang = useLanguageStore.getState().language;
  const key = `${lang}:${year}`;
  const cached = calendarYearCache.get(key);
  if (cached) return cached;

  const { data } = await api.get<CalendarYearResponse>(`/api/calendar/year/${year}`, {
    params: { lang },
  });
  calendarYearCache.set(key, data);
  return data;
}

// fetchSaints loads one page of the curated saints index (Doctors + Fathers).
// Search, month filter, sort and pagination all run on the backend.
export async function fetchSaints(params: SaintsListParams = {}): Promise<SaintsListResponse> {
  const lang = useLanguageStore.getState().language;
  const { data } = await api.get<SaintsListResponse>('/api/saints', {
    params: { lang, ...params },
  });
  return data;
}

// fetchRelated returns graph neighbors for one or more entity ids (verse,
// catechism paragraph, saint, …), keyed by id, optionally filtered by kind.
export async function fetchRelated(
  ids: string[],
  opts: { kinds?: string[]; lang?: string } = {},
): Promise<RelatedResponse> {
  if (ids.length === 0) return {};
  const lang = opts.lang ?? useLanguageStore.getState().language;
  const { data } = await api.get<RelatedResponse>('/api/related', {
    params: { lang, ids: ids.join(','), kinds: opts.kinds?.join(',') },
  });
  return data;
}

// fetchSaintRomcalIds returns the calendar day ids that have a saint profile,
// so the santoral can make only those rows tappable.
export async function fetchSaintRomcalIds(): Promise<string[]> {
  const { data } = await api.get<SaintRomcalIdsResponse>('/api/saints/romcal-ids');
  return data.romcal_ids;
}

// fetchSaint loads one saint's profile by our id (SAINT.*) or a romcal day id
// (so a santoral row can open it), localized.
export async function fetchSaint(key: string): Promise<SaintDetail> {
  const lang = useLanguageStore.getState().language;
  const { data } = await api.get<SaintDetail>(`/api/saints/${encodeURIComponent(key)}`, {
    params: { lang },
  });
  return data;
}

// fetchCalendarDay loads the celebrations for a single date (ISO YYYY-MM-DD),
// defaulting to the device's local date when omitted.
export async function fetchCalendarDay(date?: string): Promise<CalendarDayResponse> {
  const path = date ? `/api/calendar/${date}` : `/api/calendar/${todayLocalISO()}`;
  const { data } = await api.get<CalendarDayResponse>(path, {
    params: { lang: useLanguageStore.getState().language },
  });
  return data;
}

// --- Catechism --------------------------------------------------------------

// fetchCatechism loads a page of CCC paragraphs from `from`, optionally capped
// at `to` (to scope a request to one part), in the given language edition.
export async function fetchCatechism(
  from: number,
  to?: number,
  limit = 50,
  lang = 'en',
): Promise<CatechismListResponse> {
  const { data } = await api.get<CatechismListResponse>('/api/catechism', {
    params: { from, limit, lang, ...(to ? { to } : {}) },
  });
  return data;
}

export async function searchBible(
  q: string,
  lang: string,
  translation?: string,
): Promise<BibleSearchResponse> {
  const { data } = await api.get<BibleSearchResponse>('/api/bible/search', {
    params: { q, lang, ...(translation ? { translation } : {}) },
  });
  return data;
}

export async function searchCatechism(q: string, lang: string): Promise<CatechismSearchResponse> {
  const { data } = await api.get<CatechismSearchResponse>('/api/catechism/search', {
    params: { q, lang },
  });
  return data;
}

// --- Streaks ----------------------------------------------------------------

export async function checkinStreak(activityType: ActivityType): Promise<StreakResponse> {
  const { data } = await api.post<StreakResponse>('/api/streak/checkin', {
    date: todayLocalISO(),
    activityType,
  });
  return data;
}

export async function fetchStreak(): Promise<StreakResponse> {
  const { data } = await api.get<StreakResponse>('/api/streak', {
    params: { date: todayLocalISO() },
  });
  return data;
}

export async function fetchStreakHistory(
  from: string,
  to: string,
): Promise<StreakHistoryResponse> {
  const { data } = await api.get<StreakHistoryResponse>('/api/streak/history', {
    params: { from, to },
  });
  return data;
}

// --- Preferences --------------------------------------------------------

export async function fetchPreferences(): Promise<UserPreferences> {
  const { data } = await api.get<UserPreferences>('/api/preferences');
  return data;
}

export async function updatePreferences(patch: UserPreferences): Promise<UserPreferences> {
  const { data } = await api.patch<UserPreferences>('/api/preferences', patch);
  return data;
}

// --- Push notifications ---------------------------------------------------

export async function registerDeviceToken(token: string, platform: 'ios' | 'android'): Promise<void> {
  await api.post('/api/notifications/token', { token, platform });
}

export async function unregisterDeviceToken(token: string): Promise<void> {
  await api.delete(`/api/notifications/token/${encodeURIComponent(token)}`);
}

// --- Bookmarks / Saved Verses ------------------------------------------------

export async function fetchSavedVerses(): Promise<SavedVersesResponse> {
  const { data } = await api.get<SavedVersesResponse>('/api/bookmarks');
  return data;
}

export async function saveVerse(payload: {
  entity_id: string;
  reference: string;
  verse_text: string;
  highlight_color?: string | null;
  note?: string | null;
}): Promise<SavedVerse> {
  const { data } = await api.post<SavedVerse>('/api/bookmarks', payload);
  return data;
}

export async function setHighlight(
  entityId: string,
  color: string | null,
): Promise<void> {
  await api.put(
    `/api/bookmarks/${encodeURIComponent(entityId)}/highlight`,
    { color },
  );
}

export async function deleteSavedVerse(entityId: string): Promise<void> {
  await api.delete(`/api/bookmarks/${encodeURIComponent(entityId)}`);
}

export async function createBookmarkGroup(
  req: CreateBookmarkGroupRequest,
): Promise<SavedVerse[]> {
  const { data } = await api.post<{ verses: SavedVerse[] }>('/api/bookmarks/group', req);
  return data.verses;
}

export async function deleteBookmarkGroup(groupId: string): Promise<void> {
  await api.delete(`/api/bookmarks/group/${encodeURIComponent(groupId)}`);
}

// --- API keys (public MCP endpoint) ------------------------------------------

export async function fetchApiKeys(): Promise<ApiKeysResponse> {
  const { data } = await api.get<ApiKeysResponse>('/api/keys');
  return data;
}

// createApiKey returns the plaintext secret. This is the only response that
// carries it — the caller must show it to the user immediately.
export async function createApiKey(name: string): Promise<CreatedApiKey> {
  const { data } = await api.post<CreatedApiKey>('/api/keys', { name });
  return data;
}

export async function revokeApiKey(id: string): Promise<void> {
  await api.delete(`/api/keys/${encodeURIComponent(id)}`);
}

export async function fetchApiKeyUsage(days = 30): Promise<ApiKeyUsageResponse> {
  const { data } = await api.get<ApiKeyUsageResponse>('/api/keys/usage', {
    params: { days },
  });
  return data;
}
