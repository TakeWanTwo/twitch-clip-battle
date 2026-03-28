import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'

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

const patchSchema = z.object({
  tournamentSize: z.union([z.literal(4), z.literal(8), z.literal(16), z.literal(32), z.literal(64), z.literal(128)]).optional(),
  clipsPerUser: z.number().int().min(1).max(10).optional(),
  votingDuration: z.union([
    z.literal(30), z.literal(60), z.literal(120),
    z.literal(180), z.literal(300), z.literal(600),
  ]).optional(),
  categoryFilter: z.string().nullable().optional(),
  twitchCategoryId: z.string().nullable().optional(),
  allowedChannels: z.array(z.string()).optional(),
  clipCreatedAfter: z.string().datetime().nullable().optional(),
  clipCreatedBefore: z.string().datetime().nullable().optional(),
})

export async function PATCH(req: NextRequest, { params }: { params: { lobbyId: string } }) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const lobby = await prisma.lobby.findUnique({ where: { id: params.lobbyId } })
  if (!lobby) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (lobby.hostId !== dbUser?.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  if (lobby.status !== 'WAITING') {
    return NextResponse.json({ error: 'Settings can only be changed while waiting' }, { status: 400 })
  }

  const body = await req.json()
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })

  const updated = await prisma.lobby.update({
    where: { id: params.lobbyId },
    data: {
      ...(parsed.data.tournamentSize !== undefined && { tournamentSize: parsed.data.tournamentSize }),
      ...(parsed.data.clipsPerUser !== undefined && { clipsPerUser: parsed.data.clipsPerUser }),
      ...(parsed.data.votingDuration !== undefined && { votingDuration: parsed.data.votingDuration }),
      ...(parsed.data.categoryFilter !== undefined && { categoryFilter: parsed.data.categoryFilter }),
      ...(parsed.data.twitchCategoryId !== undefined && { twitchCategoryId: parsed.data.twitchCategoryId }),
      ...(parsed.data.allowedChannels !== undefined && { allowedChannels: parsed.data.allowedChannels.join(',') }),
      ...(parsed.data.clipCreatedAfter !== undefined && { clipCreatedAfter: parsed.data.clipCreatedAfter ? new Date(parsed.data.clipCreatedAfter) : null }),
      ...(parsed.data.clipCreatedBefore !== undefined && { clipCreatedBefore: parsed.data.clipCreatedBefore ? new Date(parsed.data.clipCreatedBefore) : null }),
    },
  })

  return NextResponse.json(updated)
}

export async function DELETE(req: NextRequest, { params }: { params: { lobbyId: string } }) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const lobby = await prisma.lobby.findUnique({ where: { id: params.lobbyId } })
  if (!lobby) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (lobby.hostId !== dbUser?.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  await prisma.lobby.delete({ where: { id: params.lobbyId } })
  return NextResponse.json({ ok: true })
}
