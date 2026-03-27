import Link from 'next/link'
import { auth } from '@/lib/auth'

export default async function HomePage() {
  const session = await auth()

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4">
      {/* Hero */}
      <div className="text-center max-w-2xl">
        <div className="mb-6 inline-flex items-center gap-2 bg-twitch-purple/20 border border-twitch-purple/40 rounded-full px-4 py-1.5 text-sm text-twitch-purple font-medium">
          <span>🏆</span> Twitch Clip Battle
        </div>

        <h1 className="text-5xl font-black mb-4 leading-tight">
          Lass deine Community
          <br />
          <span className="text-twitch-purple">abstimmen.</span>
        </h1>

        <p className="text-twitch-muted text-lg mb-10">
          Erstelle ein Turnier mit Twitch-Clips. Deine Zuschauer voten im Browser oder
          direkt im Chat via <code className="text-twitch-purple">!1</code> und{' '}
          <code className="text-twitch-purple">!2</code>. Am Ende steht ein Champion.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {session ? (
            <Link href="/dashboard" className="btn-primary text-center text-lg px-8 py-3">
              Dashboard öffnen
            </Link>
          ) : (
            <Link href="/login" className="btn-primary text-center text-lg px-8 py-3">
              Mit Twitch anmelden
            </Link>
          )}
          <Link href="/join" className="btn-secondary text-center text-lg px-8 py-3">
            Lobby beitreten
          </Link>
        </div>
      </div>

      {/* Features */}
      <div className="mt-20 grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-4xl w-full">
        {[
          {
            icon: '🎬',
            title: 'Clips einreichen',
            desc: 'Zuschauer reichen Twitch-Clips ein. Du als Host bestimmst die Regeln.',
          },
          {
            icon: '⚔️',
            title: 'KO-Turnier',
            desc: 'Clips treten gegeneinander an. Runde für Runde bis zum Finale.',
          },
          {
            icon: '💬',
            title: 'Chat Voting',
            desc: 'Zuschauer voten via !1 und !2 direkt im Twitch Chat.',
          },
        ].map((f) => (
          <div key={f.title} className="card text-center">
            <div className="text-4xl mb-3">{f.icon}</div>
            <h3 className="font-bold text-lg mb-2">{f.title}</h3>
            <p className="text-twitch-muted text-sm">{f.desc}</p>
          </div>
        ))}
      </div>
    </main>
  )
}
