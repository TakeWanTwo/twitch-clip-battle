import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import Link from 'next/link'
import CreateLobbyForm from '@/components/lobby/CreateLobbyForm'

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (!dbUser) redirect('/login')

  const lobbies = await prisma.lobby.findMany({
    where: { hostId: dbUser.id },
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { clips: true, members: true } } },
  })

  return (
    <main className="min-h-screen px-4 py-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <Link href="/profile" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
          {dbUser.profileImage ? (
            <img src={dbUser.profileImage} alt="" className="w-10 h-10 rounded-full" />
          ) : (
            <div className="w-10 h-10 rounded-full bg-twitch-purple/20 flex items-center justify-center text-twitch-purple font-bold">
              {dbUser.displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <p className="text-twitch-muted text-xs">Profil & Einstellungen</p>
            <h1 className="text-xl font-black">{dbUser.displayName}</h1>
          </div>
        </Link>
        <Link href="/" className="text-twitch-muted hover:text-twitch-text text-sm">
          Startseite
        </Link>
      </div>

      {/* Create lobby */}
      <div className="card mb-8">
        <h2 className="text-xl font-bold mb-6">Neue Lobby erstellen</h2>
        <CreateLobbyForm />
      </div>

      {/* Past lobbies */}
      {lobbies.length > 0 && (
        <div>
          <h2 className="text-xl font-bold mb-4">Deine Lobbies</h2>
          <div className="space-y-3">
            {lobbies.map((lobby) => (
              <Link
                key={lobby.id}
                href={`/dashboard/lobby/${lobby.id}`}
                className="card flex items-center justify-between hover:border-twitch-purple transition-colors cursor-pointer block"
              >
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <span className="font-mono text-lg font-bold text-twitch-purple">{lobby.code}</span>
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
                  <p className="text-twitch-muted text-sm">
                    {lobby.tournamentSize} Clips · {lobby._count.members} Zuschauer ·{' '}
                    {lobby._count.clips} eingereicht
                    {lobby.categoryFilter && ` · ${lobby.categoryFilter}`}
                  </p>
                </div>
                <span className="text-twitch-muted">→</span>
              </Link>
            ))}
          </div>
        </div>
      )}

    </main>
  )
}
