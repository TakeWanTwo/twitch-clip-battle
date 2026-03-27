import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import JoinLobbyClient from '@/components/lobby/JoinLobbyClient'

export default async function JoinLobbyPage({ params }: { params: { code: string } }) {
  const lobby = await prisma.lobby.findUnique({
    where: { code: params.code.toUpperCase() },
    include: {
      host: { select: { displayName: true } },
      _count: { select: { clips: true, members: true } },
    },
  })

  if (!lobby) notFound()

  return <JoinLobbyClient lobby={lobby as never} />
}
