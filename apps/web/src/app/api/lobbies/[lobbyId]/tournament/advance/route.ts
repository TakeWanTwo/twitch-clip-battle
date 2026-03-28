import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { advanceTournament, getVoteCounts } from '@/lib/tournament'
import { emitToLobby } from '@/lib/realtime'

export async function POST(req: NextRequest, { params }: { params: { lobbyId: string } }) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => ({}))
  const { winnerId } = body
  if (!winnerId) return NextResponse.json({ error: 'winnerId required' }, { status: 400 })

  const lobby = await prisma.lobby.findUnique({
    where: { id: params.lobbyId },
    include: { tournament: true },
  })
  if (!lobby) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (lobby.hostId !== dbUser?.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  if (!lobby.tournament) return NextResponse.json({ error: 'No tournament' }, { status: 400 })

  const currentMatch = await prisma.match.findFirst({
    where: { tournamentId: lobby.tournament.id, status: 'VOTING' },
    include: { votes: true, clip1: true, clip2: true },
  })

  if (!currentMatch) return NextResponse.json({ error: 'No active match' }, { status: 400 })

  if (winnerId !== currentMatch.clip1Id && winnerId !== currentMatch.clip2Id) {
    return NextResponse.json({ error: 'Invalid winnerId' }, { status: 400 })
  }

  const finalCounts = getVoteCounts(
    currentMatch.votes,
    currentMatch.clip1Id!,
    currentMatch.clip2Id!
  )

  await emitToLobby(lobby.code, 'match:finished', {
    matchId: currentMatch.id,
    winnerId,
    finalCounts,
  })

  const result = await advanceTournament(currentMatch.id, winnerId)

  if (result.done) {
    const winner = await prisma.clip.findUnique({ where: { id: result.winnerId! } })
    await emitToLobby(lobby.code, 'tournament:finished', {
      winnerId: result.winnerId!,
      clip: winner,
    })
    return NextResponse.json({ done: true, winnerId: result.winnerId })
  }

  if (result.nextMatchId) {
    const nextMatch = await prisma.match.findUnique({
      where: { id: result.nextMatchId },
      include: { clip1: true, clip2: true, votes: true },
    })
    if (nextMatch) {
      await emitToLobby(lobby.code, 'match:started', {
        match: {
          id: nextMatch.id,
          round: nextMatch.round,
          matchIndex: nextMatch.matchIndex,
          status: nextMatch.status,
          clip1: nextMatch.clip1,
          clip2: nextMatch.clip2,
          winnerId: nextMatch.winnerId,
          votingDeadline: nextMatch.votingDeadline?.toISOString() ?? null,
          clip1Votes: 0,
          clip2Votes: 0,
        },
      })
    }
  }

  return NextResponse.json({ done: false, nextMatchId: result.nextMatchId })
}
