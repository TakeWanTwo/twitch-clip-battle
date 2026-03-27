import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import VotingClient from '@/components/tournament/VotingClient'

export default async function VotePage({ params }: { params: { code: string } }) {
  const lobby = await prisma.lobby.findUnique({
    where: { code: params.code.toUpperCase() },
    include: {
      tournament: {
        include: {
          matches: {
            include: {
              clip1: true,
              clip2: true,
              winner: true,
              votes: { select: { clipId: true } },
            },
            orderBy: [{ round: 'asc' }, { matchIndex: 'asc' }],
          },
          winner: true,
        },
      },
    },
  })

  if (!lobby) notFound()

  return <VotingClient lobby={lobby as never} />
}
