// loginPathFor returns the login page for whoever is on pathname, or null when
// they are already on one.
export function loginPathFor(pathname: string): string | null {
  if (pathname === '/login' || pathname === '/admin/login') return null
  if (pathname.startsWith('/admin')) return '/admin/login'
  return `/login?next=${encodeURIComponent(pathname)}`
}

// safeNext accepts only paths of this site. Browsers read "//host" and "/\host"
// as another origin and drop control characters before parsing.
export function safeNext(next: string | null, fallback: string): string {
  return next && /^\/(?![/\\])[^\\\x00-\x1f]*$/.test(next) ? next : fallback
}
