import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import Link from 'next/link'
import DeleteAccountButton from '@/components/DeleteAccountButton'

export default async function ProfilePage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const dbUser = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (!dbUser) redirect('/login')

  const lobbies = await prisma.lobby.findMany({
    where: { hostId: dbUser.id },
    orderBy: { createdAt: 'desc' },
    include: {
      _count: { select: { clips: true, members: true } },
      tournament: { include: { winner: true } },
      clips: {
        include: { submittedBy: { select: { displayName: true } } },
        orderBy: { submittedAt: 'asc' },
      },
    },
  })

  const statusLabel: Record<string, string> = {
    WAITING: 'Wartet',
    ACTIVE: 'Läuft',
    FINISHED: 'Beendet',
  }

  return (
    <main className="min-h-screen px-4 py-8 max-w-2xl mx-auto">
      <div className="flex items-center gap-4 mb-8">
        <Link href="/dashboard" className="text-twitch-muted hover:text-twitch-text text-sm">
          ← Dashboard
        </Link>
      </div>

      {/* Profile card */}
      <div className="card mb-8">
        <div className="flex items-center gap-5">
          {dbUser.profileImage ? (
            <img
              src={dbUser.profileImage}
              alt=""
              className="w-20 h-20 rounded-full border-2 border-twitch-purple"
            />
          ) : (
            <div className="w-20 h-20 rounded-full bg-twitch-purple/20 flex items-center justify-center text-2xl font-black text-twitch-purple">
              {dbUser.displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-black">{dbUser.displayName}</h1>
            <p className="text-twitch-muted text-sm mt-1">
              {lobbies.length} {lobbies.length === 1 ? 'Lobby' : 'Lobbies'} erstellt
            </p>
          </div>
        </div>
      </div>

      {/* Lobby history */}
      <div className="mb-10">
        <h2 className="text-lg font-bold mb-4">Deine Lobbies</h2>
        {lobbies.length === 0 ? (
          <div className="card text-center py-10">
            <p className="text-twitch-muted text-sm">Noch keine Lobbies erstellt.</p>
            <Link href="/dashboard" className="btn-primary inline-block mt-4 text-sm">
              Lobby erstellen
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {lobbies.map((lobby) => (
              <div key={lobby.id} className="card">
                {/* Lobby header — clickable to lobby page */}
                <Link
                  href={`/dashboard/lobby/${lobby.id}`}
                  className="flex items-center gap-4 hover:opacity-80 transition-opacity"
                >
                  <div className="w-16 h-10 rounded overflow-hidden shrink-0 bg-twitch-dark flex items-center justify-center">
                    {lobby.tournament?.winner?.thumbnailUrl ? (
                      <img
                        src={lobby.tournament.winner.thumbnailUrl}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-twitch-muted text-lg">🎬</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-mono font-bold text-twitch-purple">{lobby.code}</span>
                      <span
                        className={`badge text-xs ${
                          lobby.status === 'ACTIVE'
                            ? 'bg-green-500/20 text-green-400'
                            : lobby.status === 'FINISHED'
                            ? 'bg-gray-500/20 text-gray-400'
                            : 'bg-yellow-500/20 text-yellow-400'
                        }`}
                      >
                        {statusLabel[lobby.status] ?? lobby.status}
                      </span>
                    </div>
                    <p className="text-twitch-muted text-xs">
                      {lobby._count.clips}/{lobby.tournamentSize} Clips ·{' '}
                      {lobby._count.members} Zuschauer ·{' '}
                      {new Date(lobby.createdAt).toLocaleDateString('de-DE', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                      })}
                      {lobby.categoryFilter && ` · ${lobby.categoryFilter}`}
                    </p>
                    {lobby.tournament?.winner && (
                      <p className="text-xs text-twitch-muted truncate mt-0.5">
                        🏆 {lobby.tournament.winner.title}
                      </p>
                    )}
                  </div>
                  <span className="text-twitch-muted shrink-0">→</span>
                </Link>

                {/* Clips — collapsible */}
                {lobby.clips.length > 0 && (
                  <details className="mt-4">
                    <summary className="text-xs font-medium text-twitch-muted cursor-pointer hover:text-twitch-text select-none list-none flex items-center gap-1">
                      <span className="text-twitch-purple">▶</span>
                      {lobby.clips.length} {lobby.clips.length === 1 ? 'Clip' : 'Clips'} anzeigen
                    </summary>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {lobby.clips.map((clip) => (
                        <a
                          key={clip.id}
                          href={`https://clips.twitch.tv/${clip.clipId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group block rounded-lg overflow-hidden border border-twitch-border hover:border-twitch-purple transition-colors"
                        >
                          <div className="relative aspect-video bg-black">
                            <img
                              src={clip.thumbnailUrl}
                              alt=""
                              className="w-full h-full object-cover group-hover:opacity-80 transition-opacity"
                            />
                            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <span className="text-2xl">▶</span>
                            </div>
                            {clip.isApproved === false && (
                              <span className="absolute top-1 right-1 badge bg-red-500/80 text-white text-xs">abgelehnt</span>
                            )}
                          </div>
                          <div className="p-2">
                            <p className="text-xs font-medium truncate">{clip.title}</p>
                            <p className="text-twitch-muted text-xs truncate">
                              {clip.broadcasterName}
                            </p>
                            <p className="text-twitch-purple text-xs mt-0.5">
                              von {clip.submittedBy.displayName}
                            </p>
                          </div>
                        </a>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Account deletion */}
      <div className="border-t border-red-500/20 pt-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-red-400">Account löschen</p>
            <p className="text-twitch-muted text-xs mt-0.5">
              Löscht deinen Account und alle Lobbies unwiderruflich.
            </p>
          </div>
          <DeleteAccountButton />
        </div>
      </div>
    </main>
  )
}
