'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function JoinPage() {
  const router = useRouter()
  const [code, setCode] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = code.trim().toUpperCase()
    if (trimmed.length >= 4) router.push(`/join/${trimmed}`)
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="card max-w-sm w-full text-center">
        <div className="text-5xl mb-4">🎮</div>
        <h1 className="text-2xl font-black mb-2">Lobby beitreten</h1>
        <p className="text-twitch-muted text-sm mb-6">
          Gib den Code ein, den dir der Streamer gegeben hat.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            className="input text-center text-3xl font-mono uppercase tracking-widest"
            placeholder="ABCD12"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={8}
            autoFocus
          />
          <button type="submit" className="btn-primary w-full">
            Beitreten
          </button>
        </form>
      </div>
    </main>
  )
}
