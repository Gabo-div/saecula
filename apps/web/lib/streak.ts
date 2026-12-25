'use client'

import { create } from 'zustand'
import type { ActivityType, StreakHistoryResponse, StreakResponse } from '@saecula/contracts'
import { todayLocalISO } from '@saecula/shared/src/lib/dates'
import { api } from './api'

interface StreakState {
  // Null until the server says it.
  current: number | null
  best: number
  // The day that is already done, not a yes or no: it would stay true past midnight
  // in a page that is left open.
  doneOn: string | null
  // The streak to celebrate when today gets done, else null.
  celebrate: number | null
  checkingIn: boolean
  refresh: () => Promise<void>
  // checkin counts today for an activity. A failure never gets in the way of
  // reading or praying.
  checkin: (activityType: ActivityType) => Promise<void>
}

const summary = (s: StreakResponse) => ({
  current: s.current,
  best: s.best,
  doneOn: s.todayDone ? todayLocalISO() : null,
})

export const useStreak = create<StreakState>((set, get) => ({
  current: null,
  best: 0,
  doneOn: null,
  celebrate: null,
  checkingIn: false,

  refresh: async () => {
    try {
      const { data } = await api.get<StreakResponse>('/api/streak', { params: { date: todayLocalISO() } })
      set(summary(data))
    } catch {
      // The number shown stays until the next check-in.
    }
  },

  checkin: async (activityType) => {
    const date = todayLocalISO()
    if (get().doneOn === date || get().checkingIn) return
    set({ checkingIn: true })
    try {
      // Today can be done already on the phone, or before this page was opened again.
      if (get().current === null) await get().refresh()
      if (get().doneOn === date) return
      const { data } = await api.post<StreakResponse>('/api/streak/checkin', { date, activityType })
      set({ ...summary(data), celebrate: data.todayDone ? data.current : null })
    } catch {
      // The next activity asks again.
    } finally {
      set({ checkingIn: false })
    }
  },
}))

export async function fetchActiveDays(from: string, to: string): Promise<Set<string>> {
  const { data } = await api.get<StreakHistoryResponse>('/api/streak/history', { params: { from, to } })
  return new Set(data.entries.map((e) => e.day))
}
