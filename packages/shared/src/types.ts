export type LobbyStatus = 'WAITING' | 'SEEDING' | 'ACTIVE' | 'FINISHED'
export type MatchStatus = 'PENDING' | 'VOTING' | 'FINISHED'
export type VoteSource = 'BROWSER' | 'CHAT'

export interface ClipSummary {
  id: string
  twitchUrl: string
  clipId: string
  title: string
  thumbnailUrl: string
  duration: number
  broadcasterName: string
  categoryName: string | null
}

export interface MatchState {
  id: string
  round: number
  matchIndex: number
  status: MatchStatus
  clip1: ClipSummary | null
  clip2: ClipSummary | null
  winnerId: string | null
  votingDeadline: string | null
  clip1Votes: number
  clip2Votes: number
}

export interface BracketState {
  totalRounds: number
  currentRound: number
  winnerId: string | null
  matches: MatchState[]
}

export interface VoteCounts {
  clip1Votes: number
  clip2Votes: number
  clip1Pct: number
  clip2Pct: number
}
