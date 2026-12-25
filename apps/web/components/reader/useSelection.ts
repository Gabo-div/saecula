import { useCallback, useRef, useState } from 'react'

type Keys = { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }

// useSelection picks passages the way files are picked: a click picks one, shift goes
// up to it, ctrl or cmd adds it. A finger has no keys, so each touch adds or removes.
export function useSelection() {
  const [picked, setPicked] = useState<string[]>([])
  const anchor = useRef<string | null>(null)

  const pick = useCallback((id: string, order: string[], keys: Keys) => {
    const selection = window.getSelection()
    // The browser also takes shift as selecting the text up to there.
    if (keys.shiftKey && anchor.current) selection?.removeAllRanges()
    // The end of dragging over a text to copy it is not a click on it.
    else if (selection?.toString()) return
    const adds = keys.ctrlKey || keys.metaKey || window.matchMedia('(pointer: coarse)').matches
    const from = anchor.current ? order.indexOf(anchor.current) : -1
    if (keys.shiftKey && from >= 0) {
      const to = order.indexOf(id)
      setPicked(order.slice(Math.min(from, to), Math.max(from, to) + 1))
      return
    }
    anchor.current = id
    setPicked((now) => {
      if (adds) return now.includes(id) ? now.filter((x) => x !== id) : [...now, id]
      return now.length === 1 && now[0] === id ? [] : [id]
    })
  }, [])

  const set = useCallback((ids: string[]) => {
    anchor.current = ids[0] ?? null
    setPicked(ids)
  }, [])

  return { picked, pick, set }
}
