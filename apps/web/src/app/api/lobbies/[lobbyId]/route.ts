import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest, { params }: { params: { lobbyId: string } }) {
  const lobby = await prisma.lobby.findUnique({
    where: { id: params.lobbyId },
    include: {
      host: { select: { id: true, displayName: true, profileImage: true } },
      _count: { select: { clips: true, members: true } },
    },
  })

  if (!lobby) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(lobby)
}

export async function PATCH(req: NextRequest, { params }: { params: { lobbyId: string } }) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const lobby = await prisma.lobby.findUnique({ where: { id: params.lobbyId } })
  if (!lobby) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (lobby.hostId !== dbUser?.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  if (lobby.status !== 'WAITING') {
    return NextResponse.json({ error: 'Cannot edit lobby after start' }, { status: 400 })
  }

  const body = await req.json()
  const updated = await prisma.lobby.update({
    where: { id: params.lobbyId },
    data: {
      tournamentSize: body.tournamentSize,
      clipsPerUser: body.clipsPerUser,
      categoryFilter: body.categoryFilter,
      twitchCategoryId: body.twitchCategoryId,
    },
  })

  return NextResponse.json(updated)
}
