import { RefreshingAuthProvider } from '@twurple/auth'
import { ChatClient } from '@twurple/chat'

interface MatchData {
  lobbyCode: string
  matchId: string
  clip1Id: string
  clip2Id: string
  votedUsers: Set<string>
}

// One ChatClient per channel, authenticated as that streamer
const channelClients = new Map<string, ChatClient>()
const activeMatches = new Map<string, MatchData>()

async function handleChatMessage(channel: string, user: string, text: string) {
  const chan = channel.replace('#', '').toLowerCase()
  const match = activeMatches.get(chan)
  if (!match) return

  const normalized = text.trim().toLowerCase()
  let clipId: string | null = null
  if (normalized === '!1') clipId = match.clip1Id
  else if (normalized === '!2') clipId = match.clip2Id
  else return

  const voteKey = `${match.matchId}:${user.toLowerCase()}`
  if (match.votedUsers.has(voteKey)) return
  match.votedUsers.add(voteKey)

  try {
    await fetch(`${process.env.NEXTJS_URL}/api/internal/chat-vote`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': process.env.INTERNAL_SECRET ?? '',
      },
      body: JSON.stringify({
        matchId: match.matchId,
        clipId,
        twitchUsername: user,
        lobbyCode: match.lobbyCode,
      }),
    })
  } catch (err) {
    console.error('[twurple] Failed to forward chat vote:', err)
  }
}

// Connections are established dynamically per streamer via joinChannel()
export async function setupChatBot() {
  console.log('[twurple] Chat bot ready — connections established dynamically per streamer')
}

export async function joinChannel(
  channel: string,
  lobbyCode: string,
  matchId: string,
  clip1Id: string,
  clip2Id: string,
  tokens: { accessToken: string; refreshToken: string }
) {
  const chan = channel.toLowerCase()

  // Always update the active match data (handles subsequent rounds in same lobby)
  activeMatches.set(chan, { lobbyCode, matchId, clip1Id, clip2Id, votedUsers: new Set() })

  // Reuse existing connection if already in this channel
  if (channelClients.has(chan)) {
    console.log(`[twurple] Updated active match for #${chan} (match ${matchId})`)
    return
  }

  const clientId = process.env.TWITCH_CLIENT_ID
  const clientSecret = process.env.TWITCH_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    console.warn('[twurple] TWITCH_CLIENT_ID/SECRET not set — skipping chat connection')
    return
  }

  const authProvider = new RefreshingAuthProvider({ clientId, clientSecret })

  await authProvider.addUserForToken(
    {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: 0,
      obtainmentTimestamp: 0,
      scope: ['chat:read'],
    },
    ['chat']
  )

  const client = new ChatClient({ authProvider, channels: [chan] })
  client.onMessage(handleChatMessage)

  await client.connect()
  channelClients.set(chan, client)
  console.log(`[twurple] Connected to #${chan} using streamer's own account`)
}

export async function leaveChannel(channel: string) {
  const chan = channel.toLowerCase()

  const client = channelClients.get(chan)
  if (client) {
    client.quit()
    channelClients.delete(chan)
  }

  activeMatches.delete(chan)
  console.log(`[twurple] Left channel #${chan}`)
}

export function updateActiveMatch(
  channel: string,
  matchId: string,
  clip1Id: string,
  clip2Id: string
) {
  const chan = channel.toLowerCase()
  const existing = activeMatches.get(chan)
  if (!existing) return
  activeMatches.set(chan, { ...existing, matchId, clip1Id, clip2Id, votedUsers: new Set() })
}
