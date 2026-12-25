import { fetch as expoFetch } from 'expo/fetch';

import { useAuthStore } from '@/store/authStore';
import { ChatError, streamChat } from './chat';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const mockFetch = expoFetch as unknown as jest.Mock;
const user = { id: '1', email: 'a@b.c', email_verified: true, role: 'user' } as const;
const request = { message: 'hola', lang: 'es' };

function respond(chunks: Uint8Array[], status = 200) {
  const queue = [...chunks];
  mockFetch.mockResolvedValue({
    ok: status < 400,
    status,
    body: {
      getReader: () => ({
        read: async () => (queue.length ? { done: false, value: queue.shift() } : { done: true }),
      }),
    },
  });
}

const bytes = (s: string) => new TextEncoder().encode(s);
const DONE = 'event: done\ndata: {"conversation_id":"c1","message_id":"m1"}\n\n';

beforeEach(() => {
  mockFetch.mockReset();
  useAuthStore.getState().setSession('abc', '2999-01-01T00:00:00Z', user);
});

it('sends the session token', async () => {
  respond([bytes(DONE)]);
  await streamChat(request, { onToken: jest.fn() });
  expect(mockFetch.mock.calls[0][1].headers.Authorization).toBe('Bearer abc');
});

it('reassembles tokens however the network splits them, even inside a character', async () => {
  const stream = bytes(`event: token\ndata: {"text":"Oración"}\n\nevent: token\ndata: {"text":" y fe"}\n\n${DONE}`);
  respond(Array.from(stream, (b) => Uint8Array.of(b)));

  const onToken = jest.fn();
  const result = await streamChat(request, { onToken });

  expect(onToken.mock.calls.map(([t]) => t).join('')).toBe('Oración y fe');
  expect(result).toEqual({ conversation_id: 'c1', message_id: 'm1' });
});

it('reports tool calls as they start and finish', async () => {
  respond([
    bytes('event: tool_start\ndata: {"name":"get_verses","ref":"1"}\n\n'),
    bytes('event: tool_end\ndata: {"name":"get_verses","ref":"1","output":[]}\n\n'),
    bytes(DONE),
  ]);
  const onToolStart = jest.fn();
  const onToolEnd = jest.fn();
  await streamChat(request, { onToken: jest.fn(), onToolStart, onToolEnd });
  expect(onToolStart).toHaveBeenCalledWith(expect.objectContaining({ name: 'get_verses', status: 'started' }));
  expect(onToolEnd).toHaveBeenCalledWith(expect.objectContaining({ name: 'get_verses', status: 'completed' }));
});

it('rejects on an error event and on a stream that just stops', async () => {
  respond([bytes('event: error\ndata: {"message":"busy"}\n\n')]);
  await expect(streamChat(request, { onToken: jest.fn() })).rejects.toThrow('busy');

  respond([bytes('event: token\ndata: {"text":"medio"}\n\n')]);
  await expect(streamChat(request, { onToken: jest.fn() })).rejects.toThrow('without completion');
});

it('ends the session on 401 but not when chat is merely disabled', async () => {
  respond([], 503);
  await expect(streamChat(request, { onToken: jest.fn() })).rejects.toEqual(new ChatError(503));
  expect(useAuthStore.getState().token).toBe('abc');

  respond([], 401);
  await expect(streamChat(request, { onToken: jest.fn() })).rejects.toMatchObject({ status: 401 });
  expect(useAuthStore.getState().token).toBeNull();
});

it('tells the daily limit apart, with its size', async () => {
  mockFetch.mockResolvedValue({ ok: false, status: 429, json: async () => ({ error: 'x', daily_limit: 30 }) });
  await expect(streamChat(request, { onToken: jest.fn() })).rejects.toMatchObject({ status: 429, dailyLimit: 30 });
});
