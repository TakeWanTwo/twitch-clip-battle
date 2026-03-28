'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface LobbyInfo {
  id: string
  code: string
  status: string
  tournamentSize: number
  clipsPerUser: number
  categoryFilter: string | null
  host: { displayName: string }
  _count: { clips: number; members: number }
}

export default function JoinLobbyClient({ lobby }: { lobby: LobbyInfo }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setLoading(true)
    setError('')

    try {
      const existingSession = localStorage.getItem('tcb_session')
      const existingLobby = localStorage.getItem('tcb_lobby_id')
      const sessionId = existingLobby === lobby.id ? existingSession : null

      const res = await fetch(`/api/lobbies/${lobby.id}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: name.trim(), ...(sessionId ? { sessionId } : {}) }),
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Fehler beim Beitreten')
        return
      }

      // Store session info in localStorage for the vote page
      localStorage.setItem('tcb_session', data.sessionId)
      localStorage.setItem('tcb_display_name', name.trim())
      localStorage.setItem('tcb_lobby_id', lobby.id)

      router.push(`/join/${lobby.code}/vote`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="card max-w-md w-full">
        <div className="text-center mb-6">
          <span className="font-mono text-4xl font-black text-twitch-purple">{lobby.code}</span>
          <p className="text-twitch-muted text-sm mt-1">
            Lobby von <strong className="text-twitch-text">{lobby.host.displayName}</strong>
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center mb-6">
          {[
            { label: 'Turniergröße', value: `${lobby.tournamentSize} Clips` },
            { label: 'Clips/User', value: lobby.clipsPerUser.toString() },
            { label: 'Zuschauer', value: lobby._count.members.toString() },
          ].map((s) => (
            <div key={s.label} className="bg-twitch-dark rounded-lg p-3">
              <p className="text-twitch-muted text-xs">{s.label}</p>
              <p className="font-bold text-sm mt-0.5">{s.value}</p>
            </div>
          ))}
        </div>

        {lobby.categoryFilter && (
          <div className="bg-twitch-purple/10 border border-twitch-purple/30 rounded-lg p-3 mb-4 text-center">
            <p className="text-sm text-twitch-purple">
              Nur Clips aus: <strong>{lobby.categoryFilter}</strong>
            </p>
          </div>
        )}

        {lobby.status === 'FINISHED' ? (
          <p className="text-center text-twitch-muted">Diese Lobby ist beendet.</p>
        ) : (
          <form onSubmit={handleJoin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-twitch-muted mb-2">
                Dein Anzeigename
              </label>
              <input
                className="input"
                placeholder="z.B. xXClipMasterXx"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={32}
                autoFocus
              />
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? 'Wird beigetreten...' : 'Lobby beitreten'}
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
