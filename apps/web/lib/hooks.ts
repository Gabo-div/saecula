'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type DependencyList } from 'react'

const never = () => () => {}

// useMounted is false for the server and for the first render here, which has to match
// it: what the browser keeps can only be read after that.
export function useMounted(): boolean {
  return useSyncExternalStore(never, () => true, () => false)
}

interface Load<T> {
  data: T | null
  error: unknown
  loading: boolean
}

// useLoad asks again when a dependency changes. What was there stays until the new
// answer arrives, and an answer that comes late never replaces a newer one.
export function useLoad<T>(ask: () => Promise<T>, deps: DependencyList): Load<T> & { again: () => void } {
  const [state, setState] = useState<Load<T>>({ data: null, error: null, loading: true })
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let current = true
    setState((s) => ({ ...s, error: null, loading: true }))
    ask().then(
      (data) => current && setState({ data, error: null, loading: false }),
      (error: unknown) => current && setState({ data: null, error, loading: false }),
    )
    return () => {
      current = false
    }
  }, [...deps, tries])
  return { ...state, again: () => setTries((n) => n + 1) }
}

// useDebounced is a text once its writer stops for a moment.
export function useDebounced(value: string, ms = 300): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return settled
}

// useMedia follows a media query; false on the server.
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', changed)
      return () => list.removeEventListener('change', changed)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

// useIntoView brings its element into view when something is opened in it: on a narrow
// screen it is below the list where the choice was made.
export function useIntoView(opened: string | null) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (opened) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [opened])
  return ref
}
