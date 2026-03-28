import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'
import { emitToLobby } from '@/lib/realtime'
import crypto from 'crypto'

const joinSchema = z.object({
  displayName: z.string().min(1).max(32),
  sessionId: z.string().uuid().optional(),
})

export async function POST(req: NextRequest, { params }: { params: { lobbyId: string } }) {
  const body = await req.json()
  const parsed = joinSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })

  const lobby = await prisma.lobby.findUnique({ where: { id: params.lobbyId } })
  if (!lobby) return NextResponse.json({ error: 'Lobby not found' }, { status: 404 })
  if (lobby.status === 'FINISHED') return NextResponse.json({ error: 'Lobby has ended' }, { status: 400 })

  const sessionId = parsed.data.sessionId ?? crypto.randomUUID()

  const member = await prisma.lobbyMember.upsert({
    where: { lobbyId_sessionId: { lobbyId: lobby.id, sessionId } },
    update: { displayName: parsed.data.displayName },
    create: {
      lobbyId: lobby.id,
      sessionId,
      displayName: parsed.data.displayName,
    },
  })

  const totalViewers = await prisma.lobbyMember.count({ where: { lobbyId: lobby.id } })

  await emitToLobby(lobby.code, 'lobby:viewer-joined', {
    displayName: parsed.data.displayName,
    totalViewers,
  })

  const res = NextResponse.json({ sessionId, memberId: member.id, lobbyCode: lobby.code })
  res.cookies.set('tcb_session', sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30,
    path: '/',
  })

  return res
}
