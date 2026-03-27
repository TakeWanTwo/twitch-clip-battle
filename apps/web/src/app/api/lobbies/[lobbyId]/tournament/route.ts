import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { seedTournament } from '@/lib/tournament'
import { emitToLobby } from '@/lib/realtime'

export async function POST(req: NextRequest, { params }: { params: { lobbyId: string } }) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const lobby = await prisma.lobby.findUnique({
    where: { id: params.lobbyId },
    include: { _count: { select: { clips: { where: { isApproved: true } } } } },
  })
  if (!lobby) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (lobby.hostId !== dbUser?.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  if (lobby.status !== 'WAITING') {
    return NextResponse.json({ error: 'Tournament already started' }, { status: 400 })
  }

  const approvedCount = lobby._count.clips
  if (approvedCount < lobby.tournamentSize) {
    return NextResponse.json(
      { error: `Need ${lobby.tournamentSize} approved clips, have ${approvedCount}` },
      { status: 400 }
    )
  }

  const tournament = await seedTournament(params.lobbyId)

  await prisma.lobby.update({ where: { id: params.lobbyId }, data: { status: 'ACTIVE' } })

  // Fetch first match to emit
  const firstMatch = await prisma.match.findFirst({
    where: { tournamentId: tournament.id, status: 'VOTING' },
    include: {
      clip1: true,
      clip2: true,
      votes: true,
    },
  })

  await emitToLobby(lobby.code, 'lobby:status-changed', { status: 'ACTIVE' })
  if (firstMatch) {
    await emitToLobby(lobby.code, 'match:started', { match: formatMatch(firstMatch) })
  }

  return NextResponse.json(tournament, { status: 201 })
}

export async function GET(req: NextRequest, { params }: { params: { lobbyId: string } }) {
  const lobby = await prisma.lobby.findUnique({ where: { id: params.lobbyId } })
  if (!lobby) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const tournament = await prisma.tournament.findUnique({
    where: { lobbyId: params.lobbyId },
    include: {
      matches: {
        include: { clip1: true, clip2: true, winner: true, votes: true },
        orderBy: [{ round: 'asc' }, { matchIndex: 'asc' }],
      },
      winner: true,
    },
  })

  if (!tournament) return NextResponse.json({ error: 'Tournament not started' }, { status: 404 })

  return NextResponse.json(tournament)
}

function formatMatch(match: {
  id: string
  round: number
  matchIndex: number
  status: string
  clip1: { id: string; twitchUrl: string; clipId: string; title: string; thumbnailUrl: string; duration: number; broadcasterName: string; categoryName: string | null } | null
  clip2: { id: string; twitchUrl: string; clipId: string; title: string; thumbnailUrl: string; duration: number; broadcasterName: string; categoryName: string | null } | null
  winnerId: string | null
  votingDeadline: Date | null
  votes: { clipId: string }[]
}) {
  const clip1Votes = match.votes.filter((v) => v.clipId === match.clip1?.id).length
  const clip2Votes = match.votes.filter((v) => v.clipId === match.clip2?.id).length

  return {
    id: match.id,
    round: match.round,
    matchIndex: match.matchIndex,
    status: match.status,
    clip1: match.clip1,
    clip2: match.clip2,
    winnerId: match.winnerId,
    votingDeadline: match.votingDeadline?.toISOString() ?? null,
    clip1Votes,
    clip2Votes,
  }
}
