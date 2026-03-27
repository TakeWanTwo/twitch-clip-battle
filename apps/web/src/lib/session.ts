import { cookies } from 'next/headers'
import crypto from 'crypto'

const SESSION_COOKIE = 'tcb_session'

export function getOrCreateSessionId(): string {
  const cookieStore = cookies()
  const existing = cookieStore.get(SESSION_COOKIE)?.value
  if (existing) return existing
  return crypto.randomUUID()
}

export function setSessionCookie(sessionId: string) {
  cookies().set(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30, // 30 days
    path: '/',
  })
}

export function getSessionId(): string | null {
  return cookies().get(SESSION_COOKIE)?.value ?? null
}
