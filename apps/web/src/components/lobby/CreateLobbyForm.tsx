'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function CreateLobbyForm() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    tournamentSize: 8,
    clipsPerUser: 2,
    categoryFilter: '',
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await fetch('/api/lobbies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tournamentSize: Number(form.tournamentSize),
          clipsPerUser: Number(form.clipsPerUser),
          categoryFilter: form.categoryFilter || undefined,
        }),
      })
      const lobby = await res.json()
      if (res.ok) router.push(`/dashboard/lobby/${lobby.id}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div>
          <label className="block text-sm font-medium text-twitch-muted mb-2">
            Turniergröße
          </label>
          <select
            className="input"
            value={form.tournamentSize}
            onChange={(e) => setForm({ ...form, tournamentSize: Number(e.target.value) })}
          >
            <option value={8}>8 Clips</option>
            <option value={16}>16 Clips</option>
            <option value={32}>32 Clips</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-twitch-muted mb-2">
            Clips pro User
          </label>
          <input
            type="number"
            min={1}
            max={10}
            className="input"
            value={form.clipsPerUser}
            onChange={(e) => setForm({ ...form, clipsPerUser: Number(e.target.value) })}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-twitch-muted mb-2">
            Kategorie / Thema <span className="text-twitch-muted">(optional)</span>
          </label>
          <input
            type="text"
            placeholder="z.B. Just Chatting"
            className="input"
            value={form.categoryFilter}
            onChange={(e) => setForm({ ...form, categoryFilter: e.target.value })}
          />
        </div>
      </div>

      <button type="submit" disabled={loading} className="btn-primary">
        {loading ? 'Wird erstellt...' : 'Lobby erstellen'}
      </button>
    </form>
  )
}
