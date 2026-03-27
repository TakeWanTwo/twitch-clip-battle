import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { emitToLobby } from '@/lib/realtime'

export async function PATCH(
  req: NextRequest,
  { params }: { params: { lobbyId: string; clipId: string } }
) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const lobby = await prisma.lobby.findUnique({ where: { id: params.lobbyId } })
  if (!lobby) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (lobby.hostId !== dbUser?.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { isApproved } = await req.json()

  const clip = await prisma.clip.update({
    where: { id: params.clipId },
    data: { isApproved },
  })

  return NextResponse.json(clip)
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { lobbyId: string; clipId: string } }
) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const lobby = await prisma.lobby.findUnique({ where: { id: params.lobbyId } })
  if (!lobby) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (lobby.hostId !== dbUser?.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  await prisma.clip.delete({ where: { id: params.clipId } })

  await emitToLobby(lobby.code, 'lobby:clip-removed', { clipId: params.clipId })

  return NextResponse.json({ ok: true })
}
