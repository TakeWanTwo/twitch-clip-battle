import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { emitToLobby } from '@/lib/realtime'
import { decryptToken } from '@/lib/token-crypto'

export async function POST(
  req: NextRequest,
  { params }: { params: { lobbyId: string; matchId: string } }
) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const lobby = await prisma.lobby.findUnique({ where: { id: params.lobbyId } })
  if (!lobby) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (lobby.hostId !== dbUser?.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  if (lobby.status !== 'ACTIVE') return NextResponse.json({ error: 'Lobby not active' }, { status: 400 })

  const match = await prisma.match.findUnique({
    where: { id: params.matchId },
    include: { clip1: true, clip2: true, tournament: true },
  })

  if (!match) return NextResponse.json({ error: 'Match not found' }, { status: 404 })
  if (match.tournament.lobbyId !== params.lobbyId) return NextResponse.json({ error: 'Match not in this lobby' }, { status: 403 })
  if (match.status !== 'PENDING') return NextResponse.json({ error: 'Match already started or finished' }, { status: 400 })

  const votingDeadline = new Date(Date.now() + lobby.votingDuration * 1000)

  await prisma.match.update({
    where: { id: params.matchId },
    data: { status: 'VOTING', votingDeadline },
  })

  await emitToLobby(lobby.code, 'match:started', {
    match: {
      id: match.id,
      round: match.round,
      matchIndex: match.matchIndex,
      status: 'VOTING',
      clip1: match.clip1,
      clip2: match.clip2,
      winnerId: null,
      votingDeadline: votingDeadline.toISOString(),
      clip1Votes: 0,
      clip2Votes: 0,
    },
  })

  // Connect chat bot as the streamer's own account
  try {
    const accessToken = decryptToken(dbUser.accessToken)
    const refreshToken = decryptToken(dbUser.refreshToken)
    const channel = dbUser.displayName.toLowerCase()

    await fetch(`${process.env.REALTIME_SERVER_URL}/internal/join-channel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': process.env.INTERNAL_SECRET ?? '',
      },
      body: JSON.stringify({
        channel,
        lobbyCode: lobby.code,
        matchId: match.id,
        clip1Id: match.clip1Id,
        clip2Id: match.clip2Id,
        accessToken,
        refreshToken,
      }),
    })
  } catch (err) {
    console.warn('[start-voting] Could not connect to Twitch chat:', err)
  }

  return NextResponse.json({ ok: true })
}
