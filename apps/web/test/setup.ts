import { mock } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'

GlobalRegistrator.register({ url: 'http://localhost:3000/' })
;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true

export const routerCalls: string[] = []
export const location = { pathname: '/' }

const router = {
  push: (path: string) => routerCalls.push(path),
  replace: (path: string) => routerCalls.push(path),
  refresh: () => {},
}
mock.module('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => location.pathname,
}))
