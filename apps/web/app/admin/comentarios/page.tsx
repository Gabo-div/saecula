'use client'

import { adminApi, apiErrorMessage } from '@/lib/api'
import { useLoad } from '@/lib/hooks'

export default function FeedbackPage() {
  const { data, error, loading } = useLoad(adminApi.feedback, [])
  return (
    <div className="page-stack">
      <div className="page-head">
        <h1>Comentarios</h1>
      </div>
      {error ? <div className="error">{apiErrorMessage(error)}</div> : null}
      {loading && <p className="status-line">Cargando…</p>}
      {data?.length === 0 && <p className="status-line">Aún no hay comentarios.</p>}
      {data?.map((f) => (
        <article className="card" key={f.id}>
          {f.message && <p style={{ whiteSpace: 'pre-wrap', marginTop: 0 }}>{f.message}</p>}
          {f.answer && (
            <details open={!f.message}>
              <summary>Respuesta reportada</summary>
              <p style={{ whiteSpace: 'pre-wrap', marginTop: 12 }}>
                <strong>{f.question}</strong>
              </p>
              <p style={{ whiteSpace: 'pre-wrap', margin: '8px 0 12px' }}>{f.answer}</p>
            </details>
          )}
          <p className="status-line">
            <a href={`mailto:${f.email}`}>{f.email}</a>, {new Date(f.created_at).toLocaleString('es-ES')},{' '}
            {[f.platform, f.app_version].filter(Boolean).join(' ')}
          </p>
        </article>
      ))}
    </div>
  )
}
