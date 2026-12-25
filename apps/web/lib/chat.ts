import MarkdownIt from 'markdown-it'
import type { ConversationResponse, ConversationsResponse } from '@saecula/contracts'
import { readChatStream, type ChatDone, type StreamHandlers } from '@saecula/shared/src/lib/chatStream'
import { citationParts } from '@saecula/shared/src/lib/citationLabel'
import { api, authHeader, endSession } from './api'
import { entityHref } from './paths'

// ChatError tells "the assistant is off" (503) and "no more questions today" (429)
// from the other failures.
export class ChatError extends Error {
  constructor(
    public status: number,
    public dailyLimit?: number,
  ) {
    super(`chat request failed (${status})`)
  }
}

export async function askIgnis(
  body: { conversation_id?: string; message: string; lang: string },
  handlers: StreamHandlers & { signal: AbortSignal },
): Promise<ChatDone> {
  // axios cannot read an answer while it is being written.
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeader() },
    body: JSON.stringify(body),
    signal: handlers.signal,
  })
  if (res.status === 401) endSession()
  if (!res.ok || !res.body) {
    const limit = res.status === 429 ? (await res.json().catch(() => null))?.daily_limit : undefined
    throw new ChatError(res.status, limit)
  }
  return readChatStream(res.body, handlers)
}

export async function listConversations() {
  const { data } = await api.get<ConversationsResponse>('/api/chat/conversations')
  return data.conversations
}

export async function getConversation(id: string) {
  const { data } = await api.get<ConversationResponse>(`/api/chat/conversations/${encodeURIComponent(id)}`)
  return data.messages
}

export async function deleteConversation(id: string) {
  await api.delete(`/api/chat/conversations/${encodeURIComponent(id)}`)
}

// The answers are written by a model: no HTML of its own, and no pictures, which would
// be asked for from whatever site it names.
const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true }).disable('image')

// The citations of the answers (CCC.1996, JHN.3.16) become links.
markdown.core.ruler.push('citations', (state) => {
  const label = (state.env as { label: (id: string) => string }).label
  for (const block of state.tokens) {
    if (!block.children) continue
    let insideLink = 0
    block.children = block.children.flatMap((token) => {
      insideLink += token.type === 'link_open' ? 1 : token.type === 'link_close' ? -1 : 0
      if (token.type !== 'text' || insideLink > 0) return [token]
      return citationParts(token.content).flatMap((part) => {
        const text = new state.Token('text', '', 0)
        text.content = part.cite ? label(part.text) : part.text
        if (!part.cite) return [text]
        const open = new state.Token('link_open', 'a', 1)
        open.attrSet('href', entityHref(part.text) ?? '')
        open.attrSet('class', 'cite')
        return [open, text, new state.Token('link_close', 'a', -1)]
      })
    })
  }
})

// answerHtml is safe to put in the page: markdown-it escapes everything it is given.
export function answerHtml(text: string, label: (id: string) => string): string {
  return markdown.render(text, { label })
}
