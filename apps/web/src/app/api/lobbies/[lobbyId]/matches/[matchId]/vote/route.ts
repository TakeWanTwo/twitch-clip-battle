import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emitToLobby } from '@/lib/realtime'
import { getVoteCounts } from '@/lib/tournament'
import { z } from 'zod'

const voteSchema = z.object({
  clipId: z.string(),
  sessionId: z.string(),
})

export async function POST(
  req: NextRequest,
  { params }: { params: { lobbyId: string; matchId: string } }
) {
  const body = await req.json()
  const parsed = voteSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })

  const { clipId, sessionId } = parsed.data

  const match = await prisma.match.findUnique({
    where: { id: params.matchId },
    include: { tournament: { include: { lobby: true } }, votes: true },
  })

  if (!match) return NextResponse.json({ error: 'Match not found' }, { status: 404 })
  if (match.status !== 'VOTING') return NextResponse.json({ error: 'Match not in voting phase' }, { status: 400 })

  if (clipId !== match.clip1Id && clipId !== match.clip2Id) {
    return NextResponse.json({ error: 'Invalid clip' }, { status: 400 })
  }

  // Upsert vote (one per session per match)
  await prisma.vote.upsert({
    where: { matchId_voterSession: { matchId: params.matchId, voterSession: sessionId } },
    update: { clipId, source: 'BROWSER' },
    create: {
      matchId: params.matchId,
      clipId,
      voterSession: sessionId,
      source: 'BROWSER',
    },
  })

  const updatedVotes = await prisma.vote.findMany({ where: { matchId: params.matchId } })
  const counts = getVoteCounts(updatedVotes, match.clip1Id!, match.clip2Id!)

  await emitToLobby(match.tournament.lobby.code, 'vote:updated', {
    matchId: params.matchId,
    ...counts,
  })

  return NextResponse.json(counts)
}
