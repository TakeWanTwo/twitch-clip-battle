'use client'

import { useState } from 'react'

interface Props {
  lobbyId: string
  sessionId: string
  clipsPerUser: number
}

interface ClipPreview {
  title: string
  thumbnailUrl: string
  broadcasterName: string
  duration: number
  gameName: string
}

export default function ClipSubmissionForm({ lobbyId, sessionId, clipsPerUser }: Props) {
  const [url, setUrl] = useState('')
  const [preview, setPreview] = useState<ClipPreview | null>(null)
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState<string[]>([])
  const [error, setError] = useState('')

  async function fetchPreview(clipUrl: string) {
    if (!clipUrl.includes('twitch.tv')) return
    setError('')
    setPreview(null)
    try {
      const res = await fetch(`/api/twitch/clip-info?url=${encodeURIComponent(clipUrl)}`)
      if (res.ok) {
        const data = await res.json()
        setPreview(data)
      }
    } catch {}
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!url.trim()) return
    if (submitted.length >= clipsPerUser) {
      setError(`Limit erreicht: max. ${clipsPerUser} Clip(s)`)
      return
    }

    setLoading(true)
    setError('')

    try {
      const res = await fetch(`/api/lobbies/${lobbyId}/clips`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ twitchUrl: url.trim(), sessionId }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error ?? 'Fehler beim Einreichen')
        return
      }

      setSubmitted((prev) => [...prev, data.id])
      setUrl('')
      setPreview(null)
    } finally {
      setLoading(false)
    }
  }

  const remaining = clipsPerUser - submitted.length

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-bold text-lg">Clip einreichen</h2>
        <span className="text-twitch-muted text-sm">
          {remaining} / {clipsPerUser} verbleibend
        </span>
      </div>

      {submitted.length > 0 && (
        <div className="mb-4 p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
          <p className="text-green-400 text-sm">
            {submitted.length} Clip(s) erfolgreich eingereicht!
          </p>
        </div>
      )}

      {remaining > 0 ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-twitch-muted mb-2">
              Twitch Clip URL
            </label>
            <input
              className="input"
              placeholder="https://clips.twitch.tv/..."
              value={url}
              onChange={(e) => {
                setUrl(e.target.value)
                fetchPreview(e.target.value)
              }}
            />
          </div>

          {preview && (
            <div className="flex gap-3 p-3 bg-twitch-dark rounded-lg border border-twitch-border">
              <img src={preview.thumbnailUrl} alt="" className="w-24 h-14 object-cover rounded" />
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{preview.title}</p>
                <p className="text-twitch-muted text-xs">
                  {preview.broadcasterName}
                  {preview.gameName && ` · ${preview.gameName}`}
                  {` · ${Math.round(preview.duration)}s`}
                </p>
              </div>
            </div>
          )}

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <button type="submit" disabled={loading || !url.trim()} className="btn-primary">
            {loading ? 'Wird eingereicht...' : 'Clip einreichen'}
          </button>
        </form>
      ) : (
        <p className="text-twitch-muted text-sm">
          Du hast dein Limit von {clipsPerUser} Clip(s) erreicht.
        </p>
      )}
    </div>
  )
}
