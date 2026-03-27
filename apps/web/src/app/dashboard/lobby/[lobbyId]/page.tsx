import { auth } from '@/lib/auth'
import { redirect, notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import Link from 'next/link'
import HostControlPanel from '@/components/lobby/HostControlPanel'

export default async function HostLobbyPage({ params }: { params: { lobbyId: string } }) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const lobby = await prisma.lobby.findUnique({
    where: { id: params.lobbyId },
    include: {
      host: true,
      clips: {
        include: { submittedBy: { select: { displayName: true } } },
        orderBy: { submittedAt: 'asc' },
      },
      tournament: {
        include: {
          matches: {
            include: { clip1: true, clip2: true, winner: true },
            orderBy: [{ round: 'asc' }, { matchIndex: 'asc' }],
          },
          winner: true,
        },
      },
      _count: { select: { members: true } },
    },
  })

  if (!lobby) notFound()

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (lobby.hostId !== dbUser?.id) redirect('/dashboard')

  const joinUrl = `${process.env.NEXTAUTH_URL}/join/${lobby.code}`

  return (
    <main className="min-h-screen px-4 py-8 max-w-5xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link href="/dashboard" className="text-twitch-muted hover:text-twitch-text text-sm">
          ← Dashboard
        </Link>
        <div className="flex items-center gap-3">
          <span className="font-mono text-3xl font-black text-twitch-purple">{lobby.code}</span>
          <span
            className={`badge ${
              lobby.status === 'ACTIVE'
                ? 'bg-green-500/20 text-green-400'
                : lobby.status === 'FINISHED'
                ? 'bg-gray-500/20 text-gray-400'
                : 'bg-yellow-500/20 text-yellow-400'
            }`}
          >
            {lobby.status}
          </span>
        </div>
      </div>

      <HostControlPanel lobby={lobby as never} joinUrl={joinUrl} />
    </main>
  )
}
