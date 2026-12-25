import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spinner, View, XStack, YStack } from '@/components/box';
import { Icon } from '@/components/Icon';
import { ChatError, getConversation, streamChat, type ToolCall } from '@/api/chat';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Sheet } from '@/components/Sheet';
import { Phoenix, PhoenixAvatar } from '@/components/Phoenix';
import { BottomFade, Card, Chevron, IconButton, ListRow, SectionLabel, Text, TextLink, type IconName } from '@/components/ui';
import { citationLabel, printedPlaces } from '@/lib/citationLabel';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import type { AskStackParamList } from '@/navigation/RootTabs';
import { useCatechismStore } from '@/store/catechismStore';
import { useLanguageStore } from '@/store/languageStore';
import { useReaderStore } from '@/store/readerStore';
import { useAppTheme } from '@/store/themeStore';
import { FONT, serif } from '@/theme/colors';
import MarkdownIt from 'markdown-it';

interface Turn {
  role: 'user' | 'assistant';
  content: string;
  id: string;
  model?: string;
  toolCalls?: ToolCall[];
  rating?: 'up' | 'down' | null;
}

// Matches a Catechism (CCC.2077) or Scripture (JHN.3.16, 1CO.13.4) citation.
const CITE = /\b(?:CCC\.\d{1,4}|[1-3]?[A-Z]{2,4}\.\d{1,3}\.\d{1,3})\b/g;

type Props = NativeStackScreenProps<AskStackParamList, 'Chat'>;

// markdown-it is a stateless parser; a module-level singleton is fine (and
// avoids calling hooks outside a component).
const md = new MarkdownIt({ html: false, linkify: true, breaks: true });

// --- Markdown token types (subset of markdown-it output we render) ----------

interface MdText { type: 'text'; content: string }
interface MdStrong { type: 'strong_open' | 'strong_close'; nesting: 1 | -1 }
interface MdEm { type: 'em_open' | 'em_close'; nesting: 1 | -1 }
interface MdParagraph { type: 'paragraph_open' | 'paragraph_close'; nesting: 1 | -1 }
interface MdHeading { type: 'heading_open' | 'heading_close'; nesting: 1 | -1; tag: string }
interface MdList { type: 'bullet_list_open' | 'bullet_list_close' | 'ordered_list_open' | 'ordered_list_close'; nesting: 1 | -1 }
interface MdListItem { type: 'list_item_open' | 'list_item_close'; nesting: 1 | -1 }
interface MdCode { type: 'code_block' | 'code_inline'; content: string; info?: string }
interface MdBreak { type: 'softbreak' | 'hardbreak' }
interface MdLink { type: 'link_open' | 'link_close'; nesting: 1 | -1; href: string }
interface MdInline { type: 'inline'; content: string; children?: MarkdownToken[] }

type MarkdownToken =
  | MdText
  | MdStrong
  | MdEm
  | MdParagraph
  | MdHeading
  | MdList
  | MdListItem
  | MdCode
  | MdBreak
  | MdLink
  | MdInline;

// How a citation reads, and what a tap on it does.
interface Citations {
  label: (id: string) => string;
  open: (id: string) => void;
}

// renderInline walks the inline token stream (markdown-it's token.children) and
// emits nested <Text> for strong/em so emphasis actually renders.
function renderInline(
  tokens: MarkdownToken[],
  c: any,
  cite: Citations,
  keyPrefix: string,
): React.ReactNode[] {
  let i = 0;

  const walk = (until: string): React.ReactNode[] => {
    const nodes: React.ReactNode[] = [];
    while (i < tokens.length && tokens[i].type !== until) {
      const tok = tokens[i];
      const k = `${keyPrefix}-${i}`;
      if (tok.type === 'text') {
        const parts = citationParts((tok as MdText).content);
        nodes.push(
          ...parts.map((p, idx) =>
            p.cite ? (
              <Text
                key={`${k}-cite-${idx}`}
                color={c.accent}
                bg={c.raised}
                fontSize={14}
                fontWeight="700"
                onPress={() => cite.open(p.text)}
              >
                {`\u00a0${cite.label(p.text).replace(' ', '\u00a0')}\u00a0`}
              </Text>
            ) : (
              p.text
            ),
          ),
        );
      } else if (tok.type === 'strong_open') {
        i++;
        nodes.push(
          <Text key={k} fontFamily={serif} fontWeight="700">
            {walk('strong_close')}
          </Text>,
        );
      } else if (tok.type === 'em_open') {
        i++;
        nodes.push(
          <Text key={k} fontFamily={serif} fontStyle="italic">
            {walk('em_close')}
          </Text>,
        );
      } else if (tok.type === 'code_inline') {
        nodes.push(
          <Text key={k} bg={c.raised} fontSize={15} color={c.text}>
            {(tok as MdCode).content}
          </Text>,
        );
      } else if (tok.type === 'softbreak' || tok.type === 'hardbreak') {
        nodes.push('\n');
      }
      i++;
    }
    return nodes;
  };

  return walk('');
}

// renderTokens renders the block-level token stream (from md.parse); inline
// content is taken from token.children so **bold** / *italics* work.
function renderTokens(tokens: MarkdownToken[], c: any, cite: Citations, keyPrefix: string): React.ReactNode {
  const out: React.ReactNode[] = [];
  let i = 0;
  let listDepth = 0;

  while (i < tokens.length) {
    const tok = tokens[i];
    const key = `${keyPrefix}-${i}`;

    if (tok.type === 'paragraph_open') {
      i++;
      const children: React.ReactNode[] = [];
      while (i < tokens.length && tokens[i].type !== 'paragraph_close') {
        const ti = tokens[i];
        if (ti.type === 'inline') {
          children.push(...renderInline(ti.children ?? [], c, cite, `${key}-inline`));
        } else if (ti.type === 'softbreak' || ti.type === 'hardbreak') {
          children.push('\n');
        }
        i++;
      }
      out.push(<Text key={key} color={c.text} fontFamily={serif} fontSize={18} lineHeight={27} mb={12}>{children}</Text>);
    } else if (tok.type === 'heading_open') {
      const level = parseInt(tok.tag.slice(1), 10);
      i++;
      const children: React.ReactNode[] = [];
      while (i < tokens.length && tokens[i].type !== 'heading_close') {
        const ti = tokens[i];
        if (ti.type === 'inline') {
          children.push(...renderInline(ti.children ?? [], c, cite, `${key}-heading`));
        }
        i++;
      }
      const sizes = { 1: 22, 2: 20, 3: 19 };
      out.push(
        <Text
          key={key}
          color={c.text}
          fontSize={sizes[level as keyof typeof sizes] ?? 18}
          fontWeight="700"
          pt={4}
          pb={8}
        >
          {children}
        </Text>,
      );
    } else if (tok.type === 'bullet_list_open' || tok.type === 'ordered_list_open') {
      listDepth++;
      i++;
    } else if (tok.type === 'bullet_list_close' || tok.type === 'ordered_list_close') {
      listDepth--;
      i++;
    } else if (tok.type === 'list_item_open') {
      i++;
      const children: React.ReactNode[] = [];
      while (i < tokens.length && tokens[i].type !== 'list_item_close') {
        const ti = tokens[i];
        // A nested list renders as its own, deeper items.
        if (ti.type === 'bullet_list_open' || ti.type === 'ordered_list_open') break;
        if (ti.type === 'inline') {
          children.push(...renderInline(ti.children ?? [], c, cite, `${key}-li`));
        } else if (ti.type === 'paragraph_open') {
          const pi = i; // unique per paragraph token, so inline keys never collide across paragraphs
          i++;
          while (i < tokens.length && tokens[i].type !== 'paragraph_close') {
            const tpi = tokens[i];
            if (tpi.type === 'inline') {
              children.push(...renderInline(tpi.children ?? [], c, cite, `${key}-para-${pi}`));
            }
            i++;
          }
        }
        i++;
      }
      out.push(
        <XStack key={key} gap={10} ml={(listDepth - 1) * 16} mb={8}>
          <Text color={c.accent} fontSize={18} lineHeight={27} fontWeight="700">•</Text>
          <Text flex={1} color={c.text} fontFamily={serif} fontSize={18} lineHeight={27}>
            {children}
          </Text>
        </XStack>,
      );
    } else if (tok.type === 'code_block') {
      const ct = tok as MdCode;
      out.push(
        <View key={key} bg={c.bgElevated} rounded={18} p={16} mb={12}>
          <Text fontFamily={serif} fontSize={16} lineHeight={24} color={c.text}>
            {ct.content}
          </Text>
        </View>,
      );
      i++;
    } else {
      i++;
    }
  }
  return out;
}

function renderMarkdown(content: string, c: any, cite: Citations, keyPrefix: string): React.ReactNode {
  const tokens = md.parse(content, {}) as MarkdownToken[];
  return renderTokens(tokens, c, cite, keyPrefix);
}

// ChatKey is the union of the chat block's i18n keys; typing toolLabel against
// it keeps the friendly labels type-checked at the call site.
type ChatKey = keyof import('@/i18n/locales/en').Translations['chat'];

// toolKey maps a backend tool name to its (typed) i18n key so the UI never
// shows raw tool names or JSON to the user.
const TOOL_KEYS: Record<string, ChatKey> = {
  search_scripture: 'toolSearchScripture',
  get_verses: 'toolGetVerses',
  search_catechism: 'toolSearchCatechism',
  get_catechism: 'toolGetCatechism',
  graph_related: 'toolGraphRelated',
};

// Past-tense variants, used in the details panel (the action already happened).
const TOOL_KEYS_PAST: Record<string, ChatKey> = {
  search_scripture: 'toolSearchScripturePast',
  get_verses: 'toolGetVersesPast',
  search_catechism: 'toolSearchCatechismPast',
  get_catechism: 'toolGetCatechismPast',
  graph_related: 'toolGraphRelatedPast',
};

// SUGGESTION_KEYS are the chat-block i18n keys shown on a fresh conversation.
const SUGGESTION_KEYS: ChatKey[] = [
  'suggestWhatDoesChurchTeach',
  'suggestCatechismOnFaith',
  'suggestDailyGospel',
  'suggestExplainBaptism',
];

// toolLabel returns the friendly, non-technical label for a tool; falls back
// to the raw name for tools the app does not know yet.
function toolLabel(name: string, t: TFunction): string {
  const k = TOOL_KEYS[name];
  return k ? t(`chat.${k}` as never) : name;
}

// toolLabelPast is toolLabel's past-tense form for already-finished turns.
function toolLabelPast(name: string, t: TFunction): string {
  const k = TOOL_KEYS_PAST[name];
  return k ? t(`chat.${k}` as never) : name;
}

// toolInputLabel renders a tool call's parameters as a short, user-readable
// string (e.g. the search query or the passage/paragraph range), or null when
// the call carried no usable input.
function toolInputLabel(tool: ToolCall, _t: TFunction): string | null {
  const input = tool.input && typeof tool.input === 'object' ? (tool.input as any) : null;
  if (!input) return null;
  switch (tool.name) {
    case 'search_scripture':
    case 'search_catechism': {
      const q = typeof input.query === 'string' ? input.query.trim() : '';
      return q ? `“${q}”` : null;
    }
    case 'get_verses': {
      const book = typeof input.book === 'string' ? input.book.trim().toUpperCase() : '';
      const ch = typeof input.chapter === 'number' ? input.chapter : 0;
      if (!book || ch < 1) return null;
      let s = `${book} ${ch}`;
      const from = typeof input.verse_from === 'number' ? input.verse_from : 0;
      const to = typeof input.verse_to === 'number' ? input.verse_to : 0;
      if (from > 0) s += `:${from}`;
      if (to > 0 && to !== from) s += `–${to}`;
      return s;
    }
    case 'get_catechism': {
      const from = typeof input.from === 'number' ? input.from : 0;
      if (from < 1) return null;
      const to = typeof input.to === 'number' ? input.to : 0;
      return to > 0 && to !== from ? `CCC ${from}–${to}` : `CCC ${from}`;
    }
    case 'graph_related': {
      const id = typeof input.entity_id === 'string' ? input.entity_id.trim() : '';
      return id || null;
    }
    default:
      return null;
  }
}

// toolIcon picks an icon per tool kind.
function toolIcon(name: string): IconName {
  switch (name) {
    case 'search_scripture':
    case 'search_catechism':
      return 'book-search-outline';
    case 'get_verses':
    case 'get_catechism':
      return 'book-open-variant';
    case 'graph_related':
      return 'link-variant';
    default:
      return 'cog-outline';
  }
}

// toolSummary says in one line what an answer was based on.
function toolSummary(tools: ToolCall[], t: TFunction): string {
  const lines = tools.map((tool) => {
    const input = toolInputLabel(tool, t);
    return toolLabelPast(tool.name, t) + (input ? `, ${input}` : '');
  });
  return [...new Set(lines)].join(' · ');
}

// extractRefs pulls the entity ids/paragraph numbers a tool returned so the
// details panel can show readable references (JHN.3.16, CCC.2077, ...).
function extractRefs(output: any): string[] {
  if (!output) return [];
  const refs: string[] = [];
  const arr = Array.isArray(output) ? output : [output];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const id = item.entity_id;
    if (typeof id === 'string' && id && !refs.includes(id)) refs.push(id);
    else if (typeof item.number === 'number' && item.number > 0) {
      const ccc = `CCC.${item.number}`;
      if (!refs.includes(ccc)) refs.push(ccc);
    }
  }
  return refs.slice(0, 6);
}

export function ChatScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  const { t } = useTranslation();
  const keyboard = useKeyboardInset();
  const language = useLanguageStore((s) => s.language);

  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [partial, setPartial] = useState('');
  const [currentToolCalls, setCurrentToolCalls] = useState<ToolCall[]>([]);
  const [error, setError] = useState(false);
  const [dailyLimit, setDailyLimit] = useState<number | null>(null);
  const [disabled, setDisabled] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [detailsFor, setDetailsFor] = useState<Turn | null>(null);
  const [moreFor, setMoreFor] = useState<{ turn: Turn; key: string } | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  const convId = useRef<string | undefined>(route.params?.conversationId);
  const abort = useRef<AbortController | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const lastFailed = useRef<string | null>(null);
  const streamTools = useRef<ToolCall[]>([]);
  const pendingInitialScroll = useRef(false);

  useEffect(() => {
    const id = route.params?.conversationId;
    if (!id) return;
    convId.current = id;
    void getConversation(id)
      .then((res) => {
        setTurns(
          res.messages.map((m) => ({
            role: m.role,
            content: m.content,
            id: m.id,
            model: m.metadata?.model,
            toolCalls: m.metadata?.toolCalls,
          })),
        );
        pendingInitialScroll.current = true;
      })
      .catch(() => setError(true));
  }, [route.params?.conversationId]);

  // Once the loaded history is rendered, jump to the latest message. Long chats
  // need a beat for the whole list to lay out, so retry briefly until the
  // content size stops growing.
  useEffect(() => {
    if (!pendingInitialScroll.current) return;
    let tries = 0;
    let prevSize = 0;
    const timer = setInterval(() => {
      const size = scrollRef.current?.getInnerViewNode?.() as unknown;
      const contentSize = (size as { scrollHeight?: number } | null)?.scrollHeight ?? 0;
      const settled = contentSize > 0 && contentSize === prevSize;
      prevSize = contentSize;
      tries++;
      if (settled || tries >= 20) {
        clearInterval(timer);
        pendingInitialScroll.current = false;
        scrollRef.current?.scrollToEnd({ animated: false });
      }
    }, 80);
    return () => clearInterval(timer);
  }, [turns.length]);

  useEffect(() => () => abort.current?.abort(), []);

  const goToCitation = useCallback(
    (id: string) => {
      if (id.startsWith('CCC.')) {
        const n = Number(id.slice(4));
        if (n > 0) {
          useCatechismStore.getState().focus(n);
          navigation.navigate('Catechism');
        }
        return;
      }
      useReaderStore.getState().openVerse(id);
      navigation.navigate('Bible');
    },
    [navigation],
  );
  const cite = useMemo(() => {
    const places = printedPlaces([...turns.flatMap((turn) => turn.toolCalls ?? []), ...currentToolCalls]);
    return { label: (id: string) => citationLabel(id, places), open: goToCitation };
  }, [turns, currentToolCalls, goToCitation]);

  // runStream performs the actual streaming request for a message. It does not
  // append a user turn; the caller decides whether that turn already exists
  // (send) or must be re-sent (retry).
  const runStream = useCallback(
    async (message: string) => {
      if (streaming) return;
      setError(false);
      setDailyLimit(null);
      setPartial('');
      setCurrentToolCalls([]);
      streamTools.current = [];
      setStreaming(true);

      const ctrl = new AbortController();
      abort.current = ctrl;
      let acc = '';
      try {
        const res = await streamChat(
          { conversation_id: convId.current, message, lang: language },
          {
            signal: ctrl.signal,
            onToken: (tk) => {
              acc += tk;
              setPartial(acc);
            },
            onToolStart: (tool) => {
              streamTools.current = [...streamTools.current, tool];
              setCurrentToolCalls(streamTools.current);
            },
            onToolEnd: (tool) => {
              streamTools.current = streamTools.current.map((x) =>
                x.ref === tool.ref ? { ...x, ...tool, status: 'completed' } : x,
              );
              setCurrentToolCalls(streamTools.current);
            },
          },
        );
        if (ctrl.signal.aborted) return; // a new chat was started meanwhile
        convId.current = res.conversation_id;
        setTurns((prev) => [
          ...prev,
          { role: 'assistant', content: acc, id: res.message_id, model: res.model, toolCalls: res.toolCalls ?? streamTools.current },
        ]);
      } catch (e) {
        if (e instanceof ChatError && e.status === 503) setDisabled(true);
        else if (e instanceof ChatError && e.dailyLimit) setDailyLimit(e.dailyLimit);
        else if (!ctrl.signal.aborted) {
          setError(true);
          lastFailed.current = message;
        }
      } finally {
        if (abort.current === ctrl || abort.current === null) {
          setStreaming(false);
          setPartial('');
          setCurrentToolCalls([]);
          streamTools.current = [];
          abort.current = null;
        }
      }
    },
    [streaming, language],
  );

  const send = useCallback(() => {
    const message = input.trim();
    if (!message || streaming) return;
    setInput('');
    setTurns((prev) => [...prev, { role: 'user', content: message, id: `user-${Date.now()}` }]);
    void runStream(message);
  }, [input, streaming, runStream]);

  const retry = useCallback(() => {
    const msg = lastFailed.current;
    if (msg && !streaming) void runStream(msg);
  }, [streaming, runStream]);

  // Show the floating "jump to bottom" button once the user scrolls more than a
  // screen-ish amount away from the latest message.
  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      const distanceFromEnd = contentSize.height - (contentOffset.y + layoutMeasurement.height);
      setShowScrollToBottom(distanceFromEnd > 120);
    },
    [setShowScrollToBottom],
  );

  const scrollToEnd = useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, []);

  const sendSuggestion = useCallback(
    (text: string) => {
      if (streaming) return;
      setInput('');
      setTurns((prev) => [...prev, { role: 'user', content: text, id: `user-${Date.now()}` }]);
      void runStream(text);
    },
    [streaming, runStream],
  );

  const copyTurn = useCallback(async (turn: Turn, key: string) => {
    await Clipboard.setStringAsync(turn.content);
    setCopiedId(key);
    setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 1500);
  }, []);

  const rate = useCallback((turn: Turn, val: 'up' | 'down') => {
    setTurns((prev) =>
      prev.map((x) => (x === turn ? { ...x, rating: x.rating === val ? null : val } : x)),
    );
  }, []);

  const newChat = () => {
    // Or the answer on its way would land in the new chat.
    abort.current?.abort();
    abort.current = null;
    setStreaming(false);
    setPartial('');
    setCurrentToolCalls([]);
    convId.current = undefined;
    setTurns([]);
    setError(false);
    setDailyLimit(null);
    lastFailed.current = null;
    setDetailsFor(null);
    setMoreFor(null);
    setCopiedId(null);
  };

  // Rate, copy, then a "more" menu that holds the tool-call details view.
  const renderActions = (turn: Turn, key: string) => (
    <XStack ml={-11} items="center">
      <IconButton
        tone="plain"
        icon={turn.rating === 'up' ? 'thumb-up' : 'thumb-up-outline'}
        color={turn.rating === 'up' ? c.accent : c.muted}
        onPress={() => rate(turn, 'up')}
      />
      <IconButton
        tone="plain"
        icon={turn.rating === 'down' ? 'thumb-down' : 'thumb-down-outline'}
        color={turn.rating === 'down' ? c.accent : c.muted}
        onPress={() => rate(turn, 'down')}
      />
      <IconButton
        tone="plain"
        icon={copiedId === key ? 'check' : 'content-copy'}
        color={copiedId === key ? c.accent : c.muted}
        onPress={() => copyTurn(turn, key)}
      />
      <IconButton tone="plain" icon="dots-horizontal" color={c.muted} onPress={() => setMoreFor({ turn, key })} />
    </XStack>
  );

  const renderContent = (turn: Turn, key: string) => {
    if (turn.role === 'user') {
      return (
        <View
          key={key}
          self="flex-end"
          maxW="88%"
          bg={c.raised}
          rounded={22}
          borderBottomRightRadius={6}
          px={18}
          py={12}
        >
          <Text color={c.text} fontSize={17} lineHeight={24}>
            {turn.content}
          </Text>
        </View>
      );
    }
    return (
      <YStack key={key} gap={12}>
        <Speaker note={toolSummary(turn.toolCalls ?? [], t)} />
        <View px={4}>
          {renderMarkdown(turn.content, c, cite, `msg-${key}`)}
          {renderActions(turn, key)}
        </View>
      </YStack>
    );
  };

  const runningTool = currentToolCalls[currentToolCalls.length - 1];
  const canSend = !!input.trim() && !streaming;

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader
        title={t('chat.title')}
        backTestID="chat-back"
        onBack={() => navigation.getParent()?.navigate('Home' as never)}
        right={
          <>
            <IconButton icon="plus" onPress={newChat} />
            <IconButton icon="clock-outline" testID="chat-history" onPress={() => navigation.navigate('Conversations')} />
          </>
        }
      />
      <View flex={1} pb={keyboard}>
        <View flex={1}>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 48, gap: 16 }}
            onScroll={handleScroll}
            scrollEventThrottle={16}
            onContentSizeChange={() => {
              if (streaming || !showScrollToBottom) scrollRef.current?.scrollToEnd({ animated: true });
            }}
            keyboardShouldPersistTaps="handled"
          >
            {disabled ? (
              <YStack items="center" px="$5" pt="$8" gap={16}>
                <Phoenix pose="rest" size={170} />
                <Text color={c.muted} fontSize={17} lineHeight={24} text="center">
                  {t('chat.disabled')}
                </Text>
              </YStack>
            ) : turns.length === 0 && !streaming ? (
              <YStack gap={10}>
                <YStack items="center" gap={12} pt={4} pb={14}>
                  <Phoenix pose="talk" size={180} />
                  <Text color={c.text} fontSize={18} fontWeight="600" text="center">
                    {t('chat.empty')}
                  </Text>
                </YStack>
                <SectionLabel>{t('chat.suggestions')}</SectionLabel>
                {SUGGESTION_KEYS.map((k) => (
                  <Card key={k}>
                    <ListRow
                      first
                      title={t(`chat.${k}` as never)}
                      right={<Chevron />}
                      onPress={() => sendSuggestion(t(`chat.${k}` as never))}
                    />
                  </Card>
                ))}
              </YStack>
            ) : (
              turns.map((turn, i) => renderContent(turn, String(i)))
            )}

            {streaming && (
              <YStack gap={12}>
                <Speaker
                  busy={!!runningTool || !partial}
                  note={
                    runningTool
                      ? [toolLabel(runningTool.name, t), toolInputLabel(runningTool, t)].filter(Boolean).join(' ')
                      : partial
                        ? ''
                        : t('chat.thinking')
                  }
                />
                {partial ? <View px={4}>{renderMarkdown(partial, c, cite, 'streaming')}</View> : null}
              </YStack>
            )}

            {dailyLimit !== null && (
              <Text color={c.muted} fontSize={16} text="center">
                {t('chat.dailyLimit', { limit: dailyLimit })}
              </Text>
            )}

            {error && (
              <YStack items="center">
                <Text color={c.error} fontSize={16} text="center">
                  {t('chat.error')}
                </Text>
                <TextLink label={t('chat.retry')} onPress={retry} />
              </YStack>
            )}
          </ScrollView>
          <BottomFade height={72} />

          {/* Floating "jump to latest" button */}
          {showScrollToBottom && !disabled && (
            <View position="absolute" l={0} r={0} b={8} items="center" pointerEvents="box-none">
              <IconButton icon="chevron-down" tone="raised" onPress={scrollToEnd} />
            </View>
          )}
        </View>

        {!disabled && (
          <XStack
            mx="$4"
            mt={4}
            mb={insets.bottom + 16}
            items="flex-end"
            minH={56}
            pl={20}
            pr={6}
            py={6}
            gap={8}
            rounded={28}
            bg={c.bgElevated}
          >
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={t('chat.placeholder')}
              placeholderTextColor={c.muted}
              selectionColor={c.accent}
              multiline
              editable={!streaming}
              style={{
                flex: 1,
                color: c.text,
                fontFamily: FONT.body,
                fontSize: 17,
                maxHeight: 130,
                minHeight: 44,
                paddingVertical: 11,
              }}
            />
            <View
              testID="chat-send"
              role="button"
              aria-disabled={!canSend}
              width={44}
              height={44}
              rounded={22}
              items="center"
              justify="center"
              bg={canSend ? c.fill : c.raised}
              onPress={send}
              pressStyle={{ opacity: 0.8 }}
            >
              <Icon name="arrow-up" size={24} color={canSend ? c.onFill : c.muted} />
            </View>
          </XStack>
        )}
      </View>

      <Sheet visible={detailsFor !== null} onClose={() => setDetailsFor(null)} title={t('chat.details')} maxHeight="88%">
        {detailsFor && (
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, gap: 16 }}>
            {detailsFor.model ? (
              <Text fontSize={16} color={c.muted}>
                {t('chat.model')}:{' '}
                <Text fontSize={16} fontWeight="700" color={c.text}>
                  {detailsFor.model}
                </Text>
              </Text>
            ) : null}
            <YStack gap={10}>
              <SectionLabel>{t('chat.tools')}</SectionLabel>
              {detailsFor.toolCalls && detailsFor.toolCalls.length > 0 ? (
                <Card>
                  {detailsFor.toolCalls.map((tool, i) => {
                    const refs = extractRefs(tool.output).map(cite.label);
                    return (
                      <ListRow
                        key={i}
                        first={i === 0}
                        icon={toolIcon(tool.name)}
                        title={toolLabelPast(tool.name, t)}
                        subtitle={
                          [toolInputLabel(tool, t), refs.length > 0 && `${t('chat.references')}: ${refs.join(', ')}`]
                            .filter(Boolean)
                            .join('\n') || undefined
                        }
                      />
                    );
                  })}
                </Card>
              ) : (
                <Text fontSize={16} color={c.muted}>
                  {t('chat.noTools')}
                </Text>
              )}
            </YStack>
          </ScrollView>
        )}
      </Sheet>

      {/* Per-message "more" menu */}
      <Sheet visible={moreFor !== null} onClose={() => setMoreFor(null)}>
        <Card mx="$4">
          <ListRow
            first
            icon="text-box-search-outline"
            title={t('chat.details')}
            onPress={() => {
              if (moreFor) {
                setDetailsFor(moreFor.turn);
                setMoreFor(null);
              }
            }}
          />
        </Card>
      </Sheet>
    </View>
  );
}

// An answer: the phoenix's portrait, and what it is reading or has read.
function Speaker({ note, busy = false }: { note: string; busy?: boolean }) {
  const c = useAppTheme();
  return (
    <XStack items="center" gap={10}>
      <PhoenixAvatar size={36} />
      {note ? (
        <Text flex={1} color={c.muted} fontSize={15} lineHeight={20}>
          {note}
        </Text>
      ) : null}
      {busy && <Spinner size="small" color={c.accent} />}
    </XStack>
  );
}

// citationParts splits assistant text into plain and citation segments so the
// latter can be rendered as tappable links.
function citationParts(text: string): Array<{ text: string; cite: boolean }> {
  const parts: Array<{ text: string; cite: boolean }> = [];
  let last = 0;
  for (const m of text.matchAll(CITE)) {
    const start = m.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start), cite: false });
    parts.push({ text: m[0], cite: true });
    last = start + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), cite: false });
  return parts;
}
