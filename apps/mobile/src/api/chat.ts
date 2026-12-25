import { fetch as expoFetch } from 'expo/fetch';

import { readChatStream, type ChatDone, type StreamHandlers } from '@saecula/shared/src/lib/chatStream';

import { useAuthStore } from '@/store/authStore';
import type { ConversationResponse, ConversationsResponse } from '@/types/api';

import { api } from './client';

export type { ToolCall } from '@saecula/shared/src/lib/chatStream';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL;

// ChatError carries the HTTP status so the UI can tell "chat disabled" (503)
// apart from other failures, and the size of the daily limit once it is reached.
export class ChatError extends Error {
  constructor(
    public status: number,
    public dailyLimit?: number,
  ) {
    super(`chat request failed (${status})`);
    this.name = 'ChatError';
  }
}

// streamChat posts a message and consumes the Server-Sent Events stream via
// expo/fetch (whose response.body is a real ReadableStream). It forwards answer
// tokens as they arrive and resolves with the persisted ids on completion.
export async function streamChat(
  body: { conversation_id?: string; message: string; lang: string },
  h: StreamHandlers & { signal?: AbortSignal },
): Promise<ChatDone> {
  const token = useAuthStore.getState().token;
  const res = await expoFetch(`${API_BASE_URL}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal: h.signal,
  });

  if (!res.ok) {
    if (res.status === 401) useAuthStore.getState().logout();
    const body = res.status === 429 ? await res.json().catch(() => null) : null;
    throw new ChatError(res.status, body?.daily_limit);
  }
  if (!res.body) throw new ChatError(0);

  return readChatStream(res.body, h);
}

export async function listConversations(): Promise<ConversationsResponse> {
  const { data } = await api.get<ConversationsResponse>('/api/chat/conversations');
  return data;
}

export async function getConversation(id: string): Promise<ConversationResponse> {
  const { data } = await api.get<ConversationResponse>(
    `/api/chat/conversations/${encodeURIComponent(id)}`,
  );
  return data;
}

export async function deleteConversation(id: string): Promise<void> {
  await api.delete(`/api/chat/conversations/${encodeURIComponent(id)}`);
}
