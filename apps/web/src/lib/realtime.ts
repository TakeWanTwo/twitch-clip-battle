// Notify the Railway realtime server to emit a Socket.io event to a lobby room

const REALTIME_URL = process.env.REALTIME_SERVER_URL ?? 'http://localhost:3001'
const INTERNAL_SECRET = process.env.INTERNAL_SECRET ?? ''

export async function emitToLobby(lobbyCode: string, event: string, data: unknown) {
  try {
    await fetch(`${REALTIME_URL}/internal/emit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': INTERNAL_SECRET,
      },
      body: JSON.stringify({ lobbyCode, event, data }),
    })
  } catch {
    // Non-fatal: realtime is best-effort
    console.error('[realtime] Failed to emit event', event, 'to lobby', lobbyCode)
  }
}
