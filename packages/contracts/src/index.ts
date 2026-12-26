// Shapes returned by the Go backend.

export interface User {
  id: string;
  email: string;
  email_verified: boolean;
  role: 'user' | 'admin';
}

export interface AuthResponse {
  token: string;
  expires_at: string;
  user: User;
  // Only the first time anyone gets into the account.
  first_sign_in?: boolean;
}

// GET /api/account: how the signed-in user gets in.
export interface Account {
  email: string;
  role: string;
  has_password: boolean;
  has_google: boolean;
}

// One message of GET /api/feedback, for the admins.
export interface FeedbackItem {
  id: string;
  email: string;
  message: string;
  // Set when the message reports an answer of the assistant.
  question: string;
  answer: string;
  platform: 'android' | 'ios' | 'web';
  app_version: string;
  created_at: string;
}

// An answer of the assistant that a user reports. The message is why, and can be empty.
export interface AnswerReport {
  question: string;
  answer: string;
  message: string;
}

export interface RegisterResponse {
  user: User;
}

export interface VerifyConfirmRequest {
  email: string;
  code: string;
}

export interface PasswordResetRequest {
  email: string;
  code: string;
  new_password: string;
}

export interface LocalizedText {
  language_code: string;
  translation_id: string;
  raw_content: string;
  metadata?: Record<string, unknown>;
}

export interface TimelineNode {
  id: string;
  labels: string[];
  start_year: number;
  end_year?: number;
  era?: string;
  props: Record<string, unknown>;
  text?: LocalizedText;
}

export interface TimelineResponse {
  start_year: number;
  end_year: number;
  lang: string;
  count: number;
  nodes: TimelineNode[];
}

export type LanguageCode = 'en' | 'es' | 'la';

// --- Bible ------------------------------------------------------------------

export interface Book {
  code: string;
  slug: string;
  name: string;
  testament: 'OT' | 'NT';
  chapters: number;
  start_year: number;
  end_year: number;
  era: string;
}

export interface BooksResponse {
  count: number;
  books: Book[];
}

// A verse has the same entity_id in every edition. Chapters and numbers are the ones
// the edition prints, so they can differ from the id: the English Psalm 51:1 is
// PSA.51.3.
export interface Verse {
  entity_id: string;
  number: number; // 0 for a psalm title that the edition does not count
  label?: string; // what is printed, when it is more than the number: "17a"
  title?: string; // the heading over the verse
  text: string;
  language_code: string;
  translation_id: string;
}

export interface ChapterResponse {
  book_code: string;
  book_slug: string;
  book_name: string;
  chapter: number;
  lang: string;
  verses: Verse[];
}

export interface Translation {
  id: string;
  language_code: string;
  verse_count: number;
}

export interface TranslationsResponse {
  translations: Translation[];
}

export interface DailyVerseResponse {
  date: string;
  book_code: string;
  book_name: string;
  chapter: number;
  reference: string;
  image_url?: string; // curated background; falls back to the app default
  attribution?: string; // credit for image_url, when the day's art is catalogued
  verses: Verse[]; // one verse, or a range
  catechism_numbers: number[];
  catechism_paragraphs: { number: number; text: string }[];
}

// --- Images ------------------------------------------------------------------

export interface BackgroundResponse {
  url: string;
  attribution: string;
}

// --- Daily readings ---------------------------------------------------------

export interface ReadingVerse {
  entity_id: string;
  book_code: string;
  chapter: number;
  number: number;
  label?: string;
  text?: string;
}

export interface Reading {
  type: string; // "reading_1", "responsorial_psalm", "gospel", …
  reference: string; // reconstructed citation, e.g. "Wisdom 12:13, 16-19"
  alternative?: boolean; // an option for the reading before it
  verses: ReadingVerse[];
}

export interface DailyReadingsResponse {
  date: string;
  title?: string;
  lectionary?: string;
  lang: string;
  readings: Reading[];
}

// --- Liturgical calendar ----------------------------------------------------

export interface Celebration {
  id: string;
  name: string;
  rank: string; // "SOLEMNITY" | "FEAST" | "MEMORIAL" | "OPTIONAL_MEMORIAL" | "SUNDAY" | "WEEKDAY"
  rank_name: string; // localized, e.g. "Solemnity" / "memoria"
  colors: string[]; // "WHITE" | "RED" | "GREEN" | "PURPLE" | "ROSE" | "BLACK"
  season: string; // "ADVENT" | "CHRISTMAS_TIME" | "LENT" | "PASCHAL_TRIDUUM" | "EASTER_TIME" | "ORDINARY_TIME"
  season_name: string; // localized season name
  holy_day: boolean;
  optional: boolean;
  sanctoral: boolean; // true = santoral (saints), false = proper of time
  titles?: string[];
}

export interface CalendarDayResponse {
  date: string;
  lang: string;
  celebrations: Celebration[];
}

export interface CalendarYearResponse {
  year: number;
  lang: string;
  days: Record<string, Celebration[]>; // ISO date → celebrations
}

// --- Saints -----------------------------------------------------------------

export interface SaintListItem {
  id: string;
  name: string;
  title?: string; // office/rank, e.g. "obispo y doctor de la Iglesia"
  role: string; // "saint" | "father"
  feast_month?: number; // 1-12; absent = no feast (non-romcal)
  image_url?: string;
}

export interface SaintsListResponse {
  saints: SaintListItem[];
  total: number;
  offset: number;
  limit: number;
  has_more: boolean;
}

export interface SaintRomcalIdsResponse {
  romcal_ids: string[];
}

export type SaintSort = 'name' | 'feast';

export interface SaintsListParams {
  q?: string;
  month?: number; // 1-12; 0/undefined = any
  sort?: SaintSort;
  limit?: number;
  offset?: number;
}

export interface SaintWork {
  id: string;
  title: string;
}

// --- Related (generic graph relations) --------------------------------------

// One entity related to a queried id in the concept graph.
export interface RelatedNeighbor {
  id: string;
  kind: string; // Saint | Work | Verse | CatechismParagraph | LiturgicalDay
  relation: string; // CITES | WROTE | READS_* | FOLLOWS
  outgoing: boolean; // true = queried entity → neighbor
  label: string;
  image_url?: string;
}

// Neighbors keyed by the queried entity id, for a batch of ids.
export type RelatedResponse = Record<string, RelatedNeighbor[]>;

export interface SaintDetail {
  id: string;
  romcal_id?: string;
  name: string;
  title?: string; // office/rank, e.g. "obispo y doctor de la Iglesia"
  role: string;
  born?: number; // year; negative = BC
  died?: number;
  image_url?: string;
  works: SaintWork[];
}

// --- Catechism --------------------------------------------------------------

export interface CatechismParagraph {
  number: number;
  text: string;
}

export interface CatechismListResponse {
  lang: string;
  from: number;
  has_more: boolean;
  paragraphs: CatechismParagraph[];
}

// --- Search -----------------------------------------------------------------

export interface BibleSearchResult {
  entity_id: string;
  book_code: string;
  book_name: string;
  chapter: number;
  verse: number;
  reference: string;
  text: string;
}

export interface BibleSearchResponse {
  query: string;
  results: BibleSearchResult[];
}

export interface CatechismSearchResult {
  number: number;
  snippet: string;
}

export interface CatechismSearchResponse {
  query: string;
  lang: string;
  results: CatechismSearchResult[];
}

// --- Chat (Ask) -------------------------------------------------------------

export interface ChatConversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageMetadata {
  model?: string;
  toolCalls?: {
    name: string;
    input?: any;
    output?: any;
    ref?: string;
    status: 'started' | 'completed';
  }[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: ChatMessageMetadata;
  created_at: string;
}

export interface ConversationResponse {
  conversation: ChatConversation;
  messages: ChatMessage[];
}

export interface ConversationsResponse {
  conversations: ChatConversation[];
}

// --- Streaks ---------------------------------------------------------------
export type ActivityType = 'bible' | 'readings' | 'prayer' | 'catechism';

export interface StreakResponse {
  current: number;
  best: number;
  lastActiveDay: string | null; // YYYY-MM-DD
  todayDone: boolean;
}

export interface CheckinRequest {
  date: string; // YYYY-MM-DD, client local day
  activityType: ActivityType;
}

export interface StreakHistoryEntry {
  day: string; // YYYY-MM-DD
  activityType: ActivityType;
}

export interface StreakHistoryResponse {
  entries: StreakHistoryEntry[];
}

// --- Notifications / Preferences --------------------------------------------
export interface NotificationTypePref {
  enabled: boolean;
  time?: string; // "HH:MM", local; absent = not yet set
}

export interface NotificationPrefs {
  streakReminder: NotificationTypePref;
  dailyVerse: NotificationTypePref;
  prayerPrompt: NotificationTypePref;
}

export interface ThemePrefs {
  mode: 'dark' | 'amoled' | 'light';
  accent: 'gold' | 'crimson' | 'marian' | 'olive' | 'violet';
}

export interface LanguagePrefs {
  code: LanguageCode;
}

// Reading position (book/chapter) is not a preference and stays local-only —
// only the pinned translation and the accessibility font scale sync here.
export interface ReaderPrefs {
  fontScale: number;
  translationId: string; // empty = let the backend pick a default
}

export interface UserPreferences {
  notifications?: NotificationPrefs;
  theme?: ThemePrefs;
  language?: LanguagePrefs;
  reader?: ReaderPrefs;
}

export interface RegisterDeviceTokenRequest {
  token: string;
  platform: 'ios' | 'android';
}

// --- API keys ---------------------------------------------------------------
// Credentials for the public MCP endpoint, distinct from the app's session
// token: a key never expires, is revoked rather than deleted, and cannot be
// used against /api (nor a session token against /mcp).

export interface ApiKey {
  id: string;
  name: string;
  prefix: string; // non-secret leading fragment, e.g. "sk_saecula_Ab3dEf"
  created_at: string;
  total_calls: number;
  total_errors: number;
}

export interface ApiKeysResponse {
  keys: ApiKey[];
}

// CreatedApiKey is the only place the secret ever appears. It is not stored in
// recoverable form, so a key not copied here is lost and must be replaced.
export interface CreatedApiKey {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  key: string;
}

export interface ApiKeyUsageEntry {
  key_id: string;
  prefix: string;
  day: string; // YYYY-MM-DD, UTC
  tool: string;
  calls: number;
  errors: number;
}

export interface ApiKeyUsageResponse {
  usage: ApiKeyUsageEntry[];
}

// --- Curation (admin panel) --------------------------------------------------

// A celebration that is not in the General Roman Calendar and takes the first
// place of its day.
export interface OwnCelebration {
  names: Record<LanguageCode, string>;
  rank: string;
  color: string;
}

// What the app shows on a date, in Spanish.
export interface CuratedDay {
  date: string;
  curated: boolean; // false = the built-in rotation chose the verse and the paragraph
  verse_ids: string[];
  reference: string;
  text: string;
  paragraphs: CatechismParagraph[];
  image_id: string; // '' = a picture of the rotation
  image_url: string;
  celebrations: Celebration[];
  own_celebration: OwnCelebration | null;
}

// PUT /api/curation/days/{date}. Without verses the day goes back to the rotation.
export interface CuratedDayEdit {
  verse_ids: string[];
  catechism_numbers: number[];
  image_id: string;
  own_celebration: OwnCelebration | null;
}

// The days of the next twelve months that have each kind of content.
export interface ContentCoverage {
  from: string;
  to: string;
  curated: string[];
  pictures: string[];
  readings: string[];
  calendar_until: string;
}

export interface PictureEdit {
  title: string;
  artist: string;
  source_url: string;
  license: string;
  license_url: string;
  attribution: string;
  is_background: boolean; // shown on days without a picture of their own
}

export interface Picture extends PictureEdit {
  id: string;
  url: string;
  days: number; // how many days use it
  last_day: string; // the last of them, or ''
  saint_ids: string[];
}

export interface CuratedSaintEdit {
  romcal_id: string; // '' = not in the calendar
  role: string;
  born: number | null;
  died: number | null;
  image_id: string;
  names: Partial<Record<LanguageCode, string>>; // our own; without them, the calendar's
}

export interface CuratedSaint extends CuratedSaintEdit {
  id: string;
  name: string; // what the app shows in Spanish
  image_url: string;
}

// --- Bookmarks / Saved Verses ------------------------------------------------

export interface SavedVerse {
  id: string;
  entity_id: string;
  reference: string;
  verse_text: string;
  highlight_color?: string | null;
  note?: string | null;
  // Null/undefined for a standalone bookmark; shared across the rows of a
  // multi-verse group.
  group_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavedVersesResponse {
  count: number;
  verses: SavedVerse[];
}

export interface CreateBookmarkGroupRequest {
  verses: { entity_id: string; reference: string; verse_text: string }[];
  highlight_color?: string | null;
  note?: string | null;
}
