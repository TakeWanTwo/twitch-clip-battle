'use client'

import { useEffect, useState, useRef } from 'react'
import { io, Socket } from 'socket.io-client'
import type { ServerToClientEvents, ClientToServerEvents } from '@tcb/shared'
import ClipSubmissionForm from '@/components/lobby/ClipSubmissionForm'

interface Clip {
  id: string
  clipId: string
  title: string
  thumbnailUrl: string
  duration: number
  broadcasterName: string
  categoryName: string | null
}

interface Match {
  id: string
  round: number
  matchIndex: number
  status: string
  clip1: Clip | null
  clip2: Clip | null
  winnerId: string | null
  votingDeadline: string | null
  votes: { clipId: string }[]
}

interface Props {
  lobby: {
    id: string
    code: string
    status: string
    tournamentSize: number
    clipsPerUser: number
    tournament: {
      totalRounds: number
      currentRound: number
      winnerId: string | null
      winner: Clip | null
      matches: Match[]
    } | null
  }
}

export default function VotingClient({ lobby: initialLobby }: Props) {
  const [lobby, setLobby] = useState(initialLobby)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [myVote, setMyVote] = useState<string | null>(null)
  const [voteCounts, setVoteCounts] = useState<Record<string, { c1: number; c2: number; c1Pct: number; c2Pct: number }>>({})
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null)

  useEffect(() => {
    const sid = localStorage.getItem('tcb_session')
    setSessionId(sid)
  }, [])

  useEffect(() => {
    if (!sessionId) return

    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
      process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:3001'
    )

    socketRef.current = socket

    socket.on('connect', () => {
      socket.emit('join-lobby', { lobbyCode: lobby.code, sessionToken: sessionId })
    })

    socket.on('lobby:status-changed', ({ status }) => {
      setLobby((prev) => ({ ...prev, status }))
    })

    socket.on('match:started', ({ match }) => {
      setMyVote(null)
      setLobby((prev) => {
        if (!prev.tournament) return prev
        const matches = prev.tournament.matches.map((m) =>
          m.id === match.id ? { ...match, votes: [] } : m
        )
        return {
          ...prev,
          tournament: {
            ...prev.tournament,
            matches,
            currentRound: match.round,
          },
        }
      })
    })

    socket.on('vote:updated', ({ matchId, clip1Votes, clip2Votes, clip1Pct, clip2Pct }) => {
      setVoteCounts((prev) => ({
        ...prev,
        [matchId]: { c1: clip1Votes, c2: clip2Votes, c1Pct: clip1Pct, c2Pct: clip2Pct },
      }))
    })

    socket.on('match:finished', ({ matchId, winnerId }) => {
      setLobby((prev) => {
        if (!prev.tournament) return prev
        const matches = prev.tournament.matches.map((m) =>
          m.id === matchId ? { ...m, status: 'FINISHED', winnerId } : m
        )
        return { ...prev, tournament: { ...prev.tournament, matches } }
      })
    })

    socket.on('tournament:finished', ({ winnerId, clip }) => {
      setLobby((prev) => ({
        ...prev,
        status: 'FINISHED',
        tournament: prev.tournament
          ? { ...prev.tournament, winnerId, winner: clip as Clip }
          : null,
      }))
    })

    return () => {
      socket.emit('leave-lobby', { lobbyCode: lobby.code })
      socket.disconnect()
    }
  }, [sessionId, lobby.code])

  async function castVote(matchId: string, clipId: string) {
    if (!sessionId || myVote) return
    setMyVote(clipId)

    await fetch(`/api/lobbies/${lobby.id}/matches/${matchId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clipId, sessionId }),
    })
  }

  const currentMatch = lobby.tournament?.matches.find((m) => m.status === 'VOTING')
  const counts = currentMatch ? voteCounts[currentMatch.id] : null

  // Waiting for tournament to start
  if (lobby.status === 'WAITING') {
    return (
      <main className="min-h-screen px-4 py-8 max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <span className="font-mono text-3xl font-black text-twitch-purple">{lobby.code}</span>
          <p className="text-twitch-muted text-sm mt-1">Lobby läuft – reich deinen Clip ein!</p>
        </div>
        {sessionId && (
          <ClipSubmissionForm
            lobbyId={lobby.id}
            sessionId={sessionId}
            clipsPerUser={lobby.clipsPerUser}
          />
        )}
        <div className="mt-8 text-center">
          <div className="inline-flex items-center gap-2 text-twitch-muted">
            <span className="w-2 h-2 bg-yellow-400 rounded-full animate-pulse" />
            Warte auf Turnierstart...
          </div>
        </div>
      </main>
    )
  }

  // Tournament finished
  if (lobby.status === 'FINISHED' && lobby.tournament?.winner) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="card text-center max-w-md w-full">
          <div className="text-6xl mb-4">🏆</div>
          <h1 className="text-3xl font-black mb-2">Champion!</h1>
          <img
            src={lobby.tournament.winner.thumbnailUrl}
            alt=""
            className="w-full rounded-xl mb-4"
          />
          <p className="text-xl font-bold">{lobby.tournament.winner.title}</p>
          <p className="text-twitch-muted">{lobby.tournament.winner.broadcasterName}</p>
          <a
            href={`https://clips.twitch.tv/${lobby.tournament.winner.clipId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary inline-block mt-4"
          >
            Clip ansehen
          </a>
        </div>
      </main>
    )
  }

  // Active voting
  if (!currentMatch) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-twitch-muted animate-pulse">Nächste Runde wird vorbereitet...</div>
        </div>
      </main>
    )
  }

  const c1Pct = counts?.c1Pct ?? 50
  const c2Pct = counts?.c2Pct ?? 50

  return (
    <main className="min-h-screen px-4 py-8 max-w-5xl mx-auto">
      {/* Round info */}
      <div className="text-center mb-6">
        <span className="badge bg-twitch-purple/20 text-twitch-purple text-sm px-4 py-1">
          Runde {currentMatch.round} / {lobby.tournament?.totalRounds} · Match {currentMatch.matchIndex + 1}
        </span>
        <p className="text-twitch-muted text-sm mt-2">
          Stimme für deinen Favoriten! Im Chat: <strong>!1</strong> oder <strong>!2</strong>
        </p>
      </div>

      {/* Clips side by side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Clip 1 */}
        <div
          className={`card cursor-pointer transition-all ${
            myVote === currentMatch.clip1?.id
              ? 'border-twitch-purple ring-2 ring-twitch-purple'
              : myVote
              ? 'opacity-50'
              : 'hover:border-twitch-purple'
          }`}
          onClick={() => currentMatch.clip1 && castVote(currentMatch.id, currentMatch.clip1.id)}
        >
          <div className="aspect-video mb-3">
            <iframe
              src={`https://clips.twitch.tv/embed?clip=${currentMatch.clip1?.clipId}&parent=${typeof window !== 'undefined' ? window.location.hostname : 'localhost'}&autoplay=false`}
              className="w-full h-full rounded-lg"
              allowFullScreen
            />
          </div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-bold text-sm line-clamp-2">{currentMatch.clip1?.title}</p>
              <p className="text-twitch-muted text-xs mt-0.5">{currentMatch.clip1?.broadcasterName}</p>
            </div>
            <span className="badge bg-twitch-purple/20 text-twitch-purple shrink-0 text-lg font-black px-3 py-1">
              !1
            </span>
          </div>
        </div>

        {/* Clip 2 */}
        <div
          className={`card cursor-pointer transition-all ${
            myVote === currentMatch.clip2?.id
              ? 'border-twitch-purple ring-2 ring-twitch-purple'
              : myVote
              ? 'opacity-50'
              : 'hover:border-twitch-purple'
          }`}
          onClick={() => currentMatch.clip2 && castVote(currentMatch.id, currentMatch.clip2.id)}
        >
          <div className="aspect-video mb-3">
            <iframe
              src={`https://clips.twitch.tv/embed?clip=${currentMatch.clip2?.clipId}&parent=${typeof window !== 'undefined' ? window.location.hostname : 'localhost'}&autoplay=false`}
              className="w-full h-full rounded-lg"
              allowFullScreen
            />
          </div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-bold text-sm line-clamp-2">{currentMatch.clip2?.title}</p>
              <p className="text-twitch-muted text-xs mt-0.5">{currentMatch.clip2?.broadcasterName}</p>
            </div>
            <span className="badge bg-twitch-purple/20 text-twitch-purple shrink-0 text-lg font-black px-3 py-1">
              !2
            </span>
          </div>
        </div>
      </div>

      {/* Vote bar */}
      <div className="card">
        <div className="flex justify-between text-sm font-bold mb-2">
          <span className="text-twitch-purple">{c1Pct}%</span>
          <span className="text-twitch-muted text-xs">
            {(counts?.c1 ?? 0) + (counts?.c2 ?? 0)} Votes
          </span>
          <span className="text-twitch-purple">{c2Pct}%</span>
        </div>
        <div className="h-4 bg-twitch-dark rounded-full overflow-hidden flex">
          <div
            className="h-full bg-twitch-purple transition-all duration-500 ease-out"
            style={{ width: `${c1Pct}%` }}
          />
          <div
            className="h-full bg-purple-300 transition-all duration-500 ease-out"
            style={{ width: `${c2Pct}%` }}
          />
        </div>
        {myVote && (
          <p className="text-center text-green-400 text-sm mt-3">
            Du hast abgestimmt! Warte auf das Ergebnis...
          </p>
        )}
      </div>
    </main>
  )
}
