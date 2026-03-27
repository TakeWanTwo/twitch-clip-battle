'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Clip, LobbyMember } from '@prisma/client'

interface ClipWithSubmitter extends Clip {
  submittedBy: { displayName: string }
}

interface Props {
  lobby: {
    id: string
    code: string
    status: string
    tournamentSize: number
    clipsPerUser: number
    categoryFilter: string | null
    _count: { members: number }
    clips: ClipWithSubmitter[]
    tournament: {
      currentRound: number
      totalRounds: number
      winnerId: string | null
      winner: Clip | null
      matches: {
        id: string
        round: number
        matchIndex: number
        status: string
        clip1: Clip | null
        clip2: Clip | null
        winner: Clip | null
      }[]
    } | null
  }
  joinUrl: string
}

export default function HostControlPanel({ lobby, joinUrl }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const approvedClips = lobby.clips.filter((c) => c.isApproved)

  async function copyJoinLink() {
    await navigator.clipboard.writeText(joinUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function startTournament() {
    if (!confirm(`Turnier mit ${approvedClips.length} Clips starten?`)) return
    setLoading(true)
    try {
      const res = await fetch(`/api/lobbies/${lobby.id}/tournament`, { method: 'POST' })
      if (res.ok) router.refresh()
      else {
        const err = await res.json()
        alert(err.error)
      }
    } finally {
      setLoading(false)
    }
  }

  async function advanceRound() {
    setLoading(true)
    try {
      const res = await fetch(`/api/lobbies/${lobby.id}/tournament/advance`, { method: 'POST' })
      if (res.ok) router.refresh()
    } finally {
      setLoading(false)
    }
  }

  async function removeClip(clipId: string) {
    await fetch(`/api/lobbies/${lobby.id}/clips/${clipId}`, { method: 'DELETE' })
    router.refresh()
  }

  async function toggleApproval(clipId: string, current: boolean) {
    await fetch(`/api/lobbies/${lobby.id}/clips/${clipId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isApproved: !current }),
    })
    router.refresh()
  }

  const currentMatch = lobby.tournament?.matches.find((m) => m.status === 'VOTING')

  return (
    <div className="space-y-6">
      {/* Join Info */}
      <div className="card">
        <h2 className="font-bold text-lg mb-4">Join-Link für Zuschauer</h2>
        <div className="flex gap-3">
          <input readOnly value={joinUrl} className="input font-mono text-sm" />
          <button onClick={copyJoinLink} className="btn-secondary whitespace-nowrap">
            {copied ? 'Kopiert!' : 'Kopieren'}
          </button>
        </div>
        <p className="text-twitch-muted text-sm mt-2">
          {lobby._count.members} Zuschauer beigetreten · Code:{' '}
          <strong className="text-twitch-purple font-mono">{lobby.code}</strong>
        </p>
      </div>

      {/* Tournament status */}
      {lobby.status === 'WAITING' && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-lg">
              Clips ({approvedClips.length} / {lobby.tournamentSize} benötigt)
            </h2>
            {approvedClips.length >= lobby.tournamentSize && (
              <button onClick={startTournament} disabled={loading} className="btn-primary">
                {loading ? 'Starte...' : 'Turnier starten'}
              </button>
            )}
          </div>

          {lobby.clips.length === 0 ? (
            <p className="text-twitch-muted text-sm">
              Noch keine Clips. Teile den Join-Link mit deiner Community!
            </p>
          ) : (
            <div className="space-y-3">
              {lobby.clips.map((clip) => (
                <div
                  key={clip.id}
                  className={`flex items-center gap-4 p-3 rounded-lg border ${
                    clip.isApproved ? 'border-twitch-border' : 'border-red-500/30 opacity-60'
                  }`}
                >
                  <img
                    src={clip.thumbnailUrl}
                    alt=""
                    className="w-24 h-14 object-cover rounded"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{clip.title}</p>
                    <p className="text-twitch-muted text-xs">
                      {clip.broadcasterName} · von {clip.submittedBy.displayName}
                      {clip.categoryName && ` · ${clip.categoryName}`}
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => toggleApproval(clip.id, clip.isApproved)}
                      className={`text-xs px-3 py-1 rounded ${
                        clip.isApproved
                          ? 'bg-yellow-500/20 text-yellow-400'
                          : 'bg-green-500/20 text-green-400'
                      }`}
                    >
                      {clip.isApproved ? 'Ablehnen' : 'Genehmigen'}
                    </button>
                    <button
                      onClick={() => removeClip(clip.id)}
                      className="text-xs px-3 py-1 rounded bg-red-500/20 text-red-400"
                    >
                      Löschen
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Active tournament */}
      {lobby.tournament && lobby.status === 'ACTIVE' && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-lg">
              Runde {lobby.tournament.currentRound} / {lobby.tournament.totalRounds}
            </h2>
            {currentMatch && (
              <button onClick={advanceRound} disabled={loading} className="btn-primary">
                {loading ? 'Läuft...' : 'Voting beenden & weiter'}
              </button>
            )}
          </div>

          {currentMatch && (
            <div className="flex gap-6 items-center">
              <div className="flex-1 text-center">
                <img
                  src={currentMatch.clip1?.thumbnailUrl}
                  alt=""
                  className="w-full rounded-lg mb-2"
                />
                <p className="font-medium text-sm truncate">{currentMatch.clip1?.title}</p>
              </div>
              <div className="text-2xl font-black text-twitch-purple">VS</div>
              <div className="flex-1 text-center">
                <img
                  src={currentMatch.clip2?.thumbnailUrl}
                  alt=""
                  className="w-full rounded-lg mb-2"
                />
                <p className="font-medium text-sm truncate">{currentMatch.clip2?.title}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Winner */}
      {lobby.status === 'FINISHED' && lobby.tournament?.winner && (
        <div className="card text-center border-twitch-purple">
          <div className="text-5xl mb-4">🏆</div>
          <h2 className="text-2xl font-black mb-2">Champion!</h2>
          <img
            src={lobby.tournament.winner.thumbnailUrl}
            alt=""
            className="w-64 mx-auto rounded-xl mb-3"
          />
          <p className="text-xl font-bold">{lobby.tournament.winner.title}</p>
          <p className="text-twitch-muted">{lobby.tournament.winner.broadcasterName}</p>
        </div>
      )}
    </div>
  )
}
