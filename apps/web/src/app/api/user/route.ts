import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function DELETE(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (!dbUser) return NextResponse.json({ error: 'User not found' }, { status: 404 })

  // Delete all lobbies first (cascade handles clips, members, tournament, matches, votes)
  await prisma.lobby.deleteMany({ where: { hostId: dbUser.id } })
  await prisma.user.delete({ where: { id: dbUser.id } })

  return NextResponse.json({ ok: true })
}
