'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiArrowUp, mdiCheck, mdiClockOutline, mdiContentCopy, mdiFlagOutline, mdiPlus, mdiStop, mdiTrashCanOutline } from '@mdi/js'
import type { ToolCall } from '@saecula/shared/src/lib/chatStream'
import { SUGGESTION_KEYS, toolInputLabel, TOOL_KEYS, TOOL_KEYS_PAST } from '@saecula/shared/src/lib/chatTools'
import { citationLabel, printedPlaces } from '@saecula/shared/src/lib/citationLabel'
import { Phoenix, PhoenixAvatar } from '@/components/Phoenix'
import { Dialog, Icon, IconButton, Problem, Spinner } from '@/components/ui'
import { accountApi } from '@/lib/api'
import { answerHtml, askIgnis, ChatError, deleteConversation, getConversation, listConversations } from '@/lib/chat'
import { useLoad, useMedia } from '@/lib/hooks'
import { fetchBooks } from '@/lib/library'
import { useSettings } from '@/lib/settings'

interface Turn {
  role: 'user' | 'assistant'
  content: string
  tools?: ToolCall[]
}

type Trouble = { kind: 'off' } | { kind: 'limit'; limit: number } | { kind: 'failed'; question: string }

export default function Chat({ id, question }: { id: string | undefined; question: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const language = useSettings((s) => s.language)
  const wide = useMedia('(min-width: 1180px)')
  const [historyOpen, setHistoryOpen] = useState(false)

  const past = useLoad(async () => (id ? await getConversation(id) : []), [id])
  const conversations = useLoad(listConversations, [])
  const [turns, setTurns] = useState<Turn[]>([])
  const [answer, setAnswer] = useState<{ text: string; tools: ToolCall[] } | null>(null)
  const [trouble, setTrouble] = useState<Trouble | null>(null)
  const [draft, setDraft] = useState(question)
  const conversation = useRef(id)
  const running = useRef<AbortController | null>(null)

  useEffect(() => () => running.current?.abort(), [])
  useEffect(() => {
    if (past.data) setTurns(past.data.map((m) => ({ role: m.role, content: m.content, tools: m.metadata?.toolCalls })))
  }, [past.data])

  const run = async (message: string) => {
    const control = new AbortController()
    running.current = control
    let text = ''
    let tools: ToolCall[] = []
    const show = () => !control.signal.aborted && setAnswer({ text, tools })
    setTrouble(null)
    show()
    try {
      const done = await askIgnis(
        { conversation_id: conversation.current, message, lang: language },
        {
          signal: control.signal,
          onToken: (more) => {
            text += more
            show()
          },
          onToolStart: (tool) => {
            tools = [...tools, tool]
            show()
          },
          onToolEnd: (tool) => {
            tools = tools.map((x) => (x.ref === tool.ref ? { ...x, ...tool } : x))
            show()
          },
        },
      )
      if (control.signal.aborted) return
      setTurns((now) => [...now, { role: 'assistant', content: text, tools: done.toolCalls ?? tools }])
      if (!conversation.current) {
        conversation.current = done.conversation_id
        // The address of the conversation, without opening it again.
        window.history.replaceState(null, '', `/preguntar/${done.conversation_id}`)
      }
      conversations.again()
    } catch (e) {
      if (control.signal.aborted) return
      if (e instanceof ChatError && e.status === 503) setTrouble({ kind: 'off' })
      else if (e instanceof ChatError && e.dailyLimit) setTrouble({ kind: 'limit', limit: e.dailyLimit })
      else setTrouble({ kind: 'failed', question: message })
    } finally {
      if (running.current === control) {
        running.current = null
        setAnswer(null)
      }
    }
  }

  const ask = (text: string) => {
    const message = text.trim()
    if (!message || running.current) return
    setDraft('')
    setTurns((now) => [...now, { role: 'user', content: message }])
    void run(message)
  }

  const stop = () => {
    running.current?.abort()
    running.current = null
    // What was already written is worth keeping on the screen.
    if (answer?.text) setTurns((now) => [...now, { role: 'assistant', content: answer.text, tools: answer.tools }])
    setAnswer(null)
  }

  const startOver = () => {
    stop()
    conversation.current = undefined
    setTurns([])
    setTrouble(null)
    setHistoryOpen(false)
    router.push('/preguntar')
  }

  const books = useLoad(fetchBooks, [language]).data?.books
  const named = useCallback(
    (reference: string) => reference.replace(/^\w{3}(?= )/, (code) => books?.find((b) => b.code === code)?.name ?? code),
    [books],
  )
  const label = useMemo(() => {
    const places = printedPlaces([...turns.flatMap((turn) => turn.tools ?? []), ...(answer?.tools ?? [])])
    return (citation: string) => named(citationLabel(citation, places))
  }, [turns, answer?.tools, named])

  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (turns.length > 0 || answer) end.current?.scrollIntoView({ block: 'end' })
  }, [turns.length, answer])

  const history = (
    <History
      items={conversations.data ?? []}
      current={conversation.current}
      onNew={startOver}
      onDelete={async (gone) => {
        await deleteConversation(gone)
        conversations.again()
        if (gone === conversation.current) startOver()
      }}
    />
  )
  const working = answer?.tools.findLast((tool) => tool.status === 'started')

  return (
    <main className="chat">
      {wide && <aside className="index">{history}</aside>}
      {!wide && historyOpen && (
        <Dialog title={t('chat.history')} onClose={() => setHistoryOpen(false)}>
          <div className="index">{history}</div>
        </Dialog>
      )}

      <section>
        {!wide && (
          <div className="tools">
            <h1>{t('chat.title')}</h1>
            <span className="spring" />
            <IconButton icon={mdiPlus} label={t('chat.newChat')} onClick={startOver} />
            <IconButton icon={mdiClockOutline} label={t('chat.history')} onClick={() => setHistoryOpen(true)} />
          </div>
        )}
        <div className="talk">
          {past.error ? (
            <Problem again={past.again} />
          ) : id && !past.data ? (
            <Spinner />
          ) : turns.length === 0 ? (
            <div className="start">
              <Phoenix pose="talk" size={210} />
              <h2>{t('web.chat.intro')}</h2>
              <ul>
                {SUGGESTION_KEYS.map((key) => (
                  <li key={key}>
                    <button type="button" className="pill" onClick={() => ask(t(`chat.${key}`))}>
                      {t(`chat.${key}`)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            turns.map((turn, i) =>
              turn.role === 'user' ? (
                <p className="question" key={i}>
                  {turn.content}
                </p>
              ) : (
                <Answer key={i} question={turns[i - 1]?.content ?? ''} text={turn.content} tools={turn.tools ?? []} label={label} named={named} />
              ),
            )
          )}

          {answer && (
            <div className="answering">
              <p className="speaker" role="status">
                <PhoenixAvatar size={36} />
                {working
                  ? [t(`chat.${TOOL_KEYS[working.name] ?? 'toolWorking'}`), named(toolInputLabel(working) ?? '')].filter(Boolean).join(' ')
                  : !answer.text && t('chat.thinking')}
              </p>
              {answer.text && <Markdown text={answer.text} label={label} />}
            </div>
          )}

          {trouble?.kind === 'off' && <p className="quiet">{t('chat.disabled')}</p>}
          {trouble?.kind === 'limit' && <p className="quiet">{t('chat.dailyLimit', { limit: trouble.limit })}</p>}
          {trouble?.kind === 'failed' && (
            <Problem text={t('chat.error')} again={() => void run(trouble.question)} />
          )}
          <div ref={end} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            ask(draft)
          }}
        >
          <textarea
            rows={1}
            value={draft}
            maxLength={2000}
            aria-label={t('chat.placeholder')}
            placeholder={t('chat.placeholder')}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              ask(draft)
            }}
          />
          {answer ? (
            <button type="button" className="round main" aria-label={t('web.chat.stop')} onClick={stop}>
              <Icon path={mdiStop} />
            </button>
          ) : (
            <button className="round main" aria-label={t('web.chat.send')} disabled={!draft.trim()}>
              <Icon path={mdiArrowUp} />
            </button>
          )}
        </form>
      </section>
    </main>
  )
}

function Markdown({ text, label }: { text: string; label: (id: string) => string }) {
  const router = useRouter()
  const html = useMemo(() => answerHtml(text, label), [text, label])
  const follow = useCallback(
    (e: React.MouseEvent) => {
      const href = (e.target as Element).closest('a')?.getAttribute('href')
      if (!href?.startsWith('/') || e.ctrlKey || e.metaKey || e.shiftKey) return
      e.preventDefault()
      router.push(href)
    },
    [router],
  )
  return <div className="serif markdown" onClick={follow} dangerouslySetInnerHTML={{ __html: html }} />
}

function Answer({
  question,
  text,
  tools,
  label,
  named,
}: {
  question: string
  text: string
  tools: ToolCall[]
  label: (id: string) => string
  named: (reference: string) => string
}) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const [reporting, setReporting] = useState(false)
  const sources = [
    ...new Set(
      tools
        .filter((tool) => TOOL_KEYS_PAST[tool.name])
        .map((tool) => [t(`chat.${TOOL_KEYS_PAST[tool.name]}`), named(toolInputLabel(tool) ?? '')].filter(Boolean).join(', ')),
    ),
  ]
  return (
    <article className="answer">
      <div className="speaker">
        <PhoenixAvatar size={36} />
        {sources.length > 0 && (
          <ul>
            {sources.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        )}
      </div>
      <Markdown text={text} label={label} />
      <div className="acts">
        <IconButton
          icon={copied ? mdiCheck : mdiContentCopy}
          label={t(copied ? 'chat.copied' : 'chat.copy')}
          onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
        />
        <IconButton icon={mdiFlagOutline} label={t('chat.report')} onClick={() => setReporting(true)} />
      </div>
      {reporting && <Report question={question} answer={text} onClose={() => setReporting(false)} />}
    </article>
  )
}

function Report({ question, answer, onClose }: { question: string; answer: string; onClose: () => void }) {
  const { t } = useTranslation()
  const [message, setMessage] = useState('')
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'failed'>('writing')

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setState('sending')
    try {
      await accountApi.reportAnswer({ question, answer, message: message.trim() })
      setState('sent')
    } catch {
      setState('failed')
    }
  }

  return (
    <Dialog title={t('chat.report')} onClose={onClose}>
      {state === 'sent' ? (
        <p role="status">{t('chat.reported')}</p>
      ) : (
        <form className="report" onSubmit={(e) => void send(e)}>
          <p className="quiet">{t('chat.reportIntro')}</p>
          <label>
            {t('chat.reportReason')}
            <textarea rows={4} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} />
          </label>
          {state === 'failed' && (
            <p className="wrong" role="alert">
              {t('feedback.error')}
            </p>
          )}
          <button className="pill main" disabled={state === 'sending'}>
            {t('feedback.send')}
          </button>
        </form>
      )}
    </Dialog>
  )
}

function History({
  items,
  current,
  onNew,
  onDelete,
}: {
  items: { id: string; title: string }[]
  current: string | undefined
  onNew: () => void
  onDelete: (id: string) => Promise<void>
}) {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)
  return (
    <>
      <button type="button" className="pill" onClick={onNew}>
        <Icon path={mdiPlus} size={20} />
        {t('chat.newChat')}
      </button>
      {items.length === 0 && <p className="quiet">{t('chat.emptyHistory')}</p>}
      {failed && (
        <p className="wrong" role="alert">
          {t('web.loadError')}
        </p>
      )}
      <ul className="conversations">
        {items.map((c) => (
          <li key={c.id}>
            <Link href={`/preguntar/${c.id}`} prefetch={false} aria-current={c.id === current ? 'page' : undefined}>
              {c.title}
            </Link>
            <IconButton
              icon={mdiTrashCanOutline}
              label={`${t('common.delete')}: ${c.title}`}
              onClick={() => {
                if (!window.confirm(t('chat.deleteConfirm'))) return
                setFailed(false)
                onDelete(c.id).catch(() => setFailed(true))
              }}
            />
          </li>
        ))}
      </ul>
    </>
  )
}
