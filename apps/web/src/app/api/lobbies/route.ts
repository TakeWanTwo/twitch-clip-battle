import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'
import crypto from 'crypto'

const createSchema = z.object({
  tournamentSize: z.union([z.literal(8), z.literal(16), z.literal(32)]),
  clipsPerUser: z.number().int().min(1).max(10).default(2),
  categoryFilter: z.string().optional(),
  twitchCategoryId: z.string().optional(),
})

function generateCode(): string {
  return crypto.randomBytes(4).toString('hex').toUpperCase()
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json()
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (!dbUser) return NextResponse.json({ error: 'User not found' }, { status: 404 })

  let code = generateCode()
  // Ensure uniqueness
  while (await prisma.lobby.findUnique({ where: { code } })) {
    code = generateCode()
  }

  const lobby = await prisma.lobby.create({
    data: {
      code,
      hostId: dbUser.id,
      tournamentSize: parsed.data.tournamentSize,
      clipsPerUser: parsed.data.clipsPerUser,
      categoryFilter: parsed.data.categoryFilter,
      twitchCategoryId: parsed.data.twitchCategoryId,
    },
  })

  return NextResponse.json(lobby, { status: 201 })
}

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (!dbUser) return NextResponse.json({ error: 'User not found' }, { status: 404 })

  const lobbies = await prisma.lobby.findMany({
    where: { hostId: dbUser.id },
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { clips: true, members: true } } },
  })

  return NextResponse.json(lobbies)
}
