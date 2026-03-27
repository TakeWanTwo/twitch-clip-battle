import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emitToLobby } from '@/lib/realtime'
import { getVoteCounts } from '@/lib/tournament'
import { z } from 'zod'
import crypto from 'crypto'

const chatVoteSchema = z.object({
  matchId: z.string(),
  clipId: z.string(),
  twitchUsername: z.string(),
  lobbyCode: z.string(),
})

export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-internal-secret') ?? ''
  const expected = process.env.INTERNAL_SECRET ?? ''
  const valid =
    secret.length === expected.length &&
    expected.length > 0 &&
    crypto.timingSafeEqual(Buffer.from(secret), Buffer.from(expected))
  if (!valid) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json()
  const parsed = chatVoteSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })

  const { matchId, clipId, twitchUsername, lobbyCode } = parsed.data

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { votes: true },
  })

  if (!match || match.status !== 'VOTING') {
    return NextResponse.json({ error: 'Match not active' }, { status: 400 })
  }

  if (clipId !== match.clip1Id && clipId !== match.clip2Id) {
    return NextResponse.json({ error: 'Invalid clip' }, { status: 400 })
  }

  const voterSession = `twitch:${twitchUsername.toLowerCase()}`

  await prisma.vote.upsert({
    where: { matchId_voterSession: { matchId, voterSession } },
    update: { clipId, source: 'CHAT' },
    create: {
      matchId,
      clipId,
      voterSession,
      source: 'CHAT',
      twitchUsername,
    },
  })

  const updatedVotes = await prisma.vote.findMany({ where: { matchId } })
  const counts = getVoteCounts(updatedVotes, match.clip1Id!, match.clip2Id!)

  await emitToLobby(lobbyCode, 'vote:updated', { matchId, ...counts })

  return NextResponse.json(counts)
}
