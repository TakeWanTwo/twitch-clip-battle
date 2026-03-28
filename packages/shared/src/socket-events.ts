import type { BracketState, ClipSummary, LobbyStatus, MatchState, VoteCounts } from './types'

export interface ServerToClientEvents {
  'lobby:viewer-joined': (data: { displayName: string; totalViewers: number }) => void
  'lobby:clip-submitted': (data: { clip: ClipSummary }) => void
  'lobby:clip-removed': (data: { clipId: string }) => void
  'lobby:status-changed': (data: { status: LobbyStatus }) => void
  'tournament:started': (data: { bracket: BracketState }) => void
  'match:started': (data: { match: MatchState }) => void
  'vote:updated': (data: { matchId: string } & VoteCounts) => void
  'match:finished': (data: { matchId: string; winnerId: string; finalCounts: VoteCounts }) => void
  'match:coinflip': (data: { matchId: string; winnerId: string }) => void
  'tournament:finished': (data: { winnerId: string; clip: ClipSummary }) => void
}

export interface ClientToServerEvents {
  'join-lobby': (data: { lobbyCode: string; sessionToken: string }) => void
  'leave-lobby': (data: { lobbyCode: string }) => void
}
