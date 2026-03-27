import { RefreshingAuthProvider } from '@twurple/auth'
import { ChatClient } from '@twurple/chat'

let chatClient: ChatClient | null = null

// Active match per channel: channel → { lobbyCode, matchId, clip1Id, clip2Id, votedUsers }
const activeMatches = new Map<
  string,
  {
    lobbyCode: string
    matchId: string
    clip1Id: string
    clip2Id: string
    votedUsers: Set<string>
  }
>()

export async function setupChatBot() {
  const clientId = process.env.TWITCH_CLIENT_ID
  const clientSecret = process.env.TWITCH_CLIENT_SECRET
  const accessToken = process.env.TWITCH_BOT_ACCESS_TOKEN
  const refreshToken = process.env.TWITCH_BOT_REFRESH_TOKEN
  const username = process.env.TWITCH_BOT_USERNAME

  if (!clientId || !clientSecret || !accessToken || !username) {
    throw new Error('Missing Twitch bot credentials')
  }

  const authProvider = new RefreshingAuthProvider({ clientId, clientSecret })

  await authProvider.addUserForToken(
    {
      accessToken: accessToken,
      refreshToken: refreshToken ?? '',
      expiresIn: 0,
      obtainmentTimestamp: 0,
      scope: ['chat:read', 'chat:edit'],
    },
    ['chat']
  )

  chatClient = new ChatClient({ authProvider, channels: [] })

  chatClient.onMessage(async (channel, user, text) => {
    const chan = channel.replace('#', '').toLowerCase()
    const match = activeMatches.get(chan)
    if (!match) return

    const normalized = text.trim().toLowerCase()
    let clipId: string | null = null

    if (normalized === '!1') clipId = match.clip1Id
    else if (normalized === '!2') clipId = match.clip2Id
    else return

    // Deduplicate by Twitch username per match
    const voteKey = `${match.matchId}:${user.toLowerCase()}`
    if (match.votedUsers.has(voteKey)) return
    match.votedUsers.add(voteKey)

    // Forward to Next.js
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
  })

  await chatClient.connect()
  console.log('[twurple] Chat bot connected')
}

export async function joinChannel(
  channel: string,
  lobbyCode: string,
  matchId: string,
  clip1Id: string,
  clip2Id: string
) {
  if (!chatClient) return

  const chan = channel.toLowerCase()

  activeMatches.set(chan, {
    lobbyCode,
    matchId,
    clip1Id,
    clip2Id,
    votedUsers: new Set(),
  })

  await chatClient.join(chan)
  console.log(`[twurple] Joined channel: #${chan}`)
}

export async function leaveChannel(channel: string) {
  if (!chatClient) return

  const chan = channel.toLowerCase()
  activeMatches.delete(chan)
  chatClient.part(chan)
  console.log(`[twurple] Left channel: #${chan}`)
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

  activeMatches.set(chan, {
    ...existing,
    matchId,
    clip1Id,
    clip2Id,
    votedUsers: new Set(), // Reset for new match
  })
}
