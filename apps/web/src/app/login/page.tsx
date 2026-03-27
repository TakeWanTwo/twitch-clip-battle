'use client'

import { signIn } from 'next-auth/react'

export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="card max-w-sm w-full text-center">
        <div className="text-5xl mb-4">🏆</div>
        <h1 className="text-2xl font-black mb-2">Anmelden</h1>
        <p className="text-twitch-muted text-sm mb-8">
          Du brauchst einen Twitch-Account um Lobbies zu erstellen.
        </p>
        <button
          onClick={() => signIn('twitch', { callbackUrl: '/dashboard' })}
          className="btn-primary w-full flex items-center justify-center gap-3 text-base"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z" />
          </svg>
          Mit Twitch anmelden
        </button>
      </div>
    </main>
  )
}
