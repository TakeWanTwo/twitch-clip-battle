export interface TwitchClipData {
  id: string
  url: string
  title: string
  thumbnailUrl: string
  duration: number
  broadcasterName: string
  viewCount: number
  gameId: string
  gameName: string
  broadcasterId: string
  createdAt: string
}

export function extractClipSlug(url: string): string | null {
  // Formats:
  // https://clips.twitch.tv/SomeSlugHere
  // https://www.twitch.tv/channelname/clip/SomeSlugHere
  const patterns = [
    /clips\.twitch\.tv\/([A-Za-z0-9_-]+)/,
    /twitch\.tv\/\w+\/clip\/([A-Za-z0-9_-]+)/,
  ]
  for (const pattern of patterns) {
    const match = url.match(pattern)
    if (match) return match[1]
  }
  return null
}

// In-memory token cache
let cachedToken: string | null = null

async function getAccessToken(): Promise<string> {
  if (cachedToken) return cachedToken
  cachedToken = await getAppAccessToken()
  return cachedToken
}

export async function fetchTwitchClip(slug: string): Promise<TwitchClipData | null> {
  const clientId = process.env.TWITCH_CLIENT_ID!

  const doFetch = async (token: string) => {
    const res = await fetch(`https://api.twitch.tv/helix/clips?id=${slug}`, {
      headers: {
        'Client-Id': clientId,
        'Authorization': `Bearer ${token}`,
      },
    })
    return res
  }

  let token = await getAccessToken()
  let res = await doFetch(token)

  // Token expired — refresh once and retry
  if (res.status === 401) {
    cachedToken = null
    token = await getAccessToken()
    res = await doFetch(token)
  }

  if (!res.ok) return null

  const json = await res.json()
  const clip = json.data?.[0]
  if (!clip) return null

  // Fetch game name
  let gameName = ''
  if (clip.game_id) {
    const gameRes = await fetch(`https://api.twitch.tv/helix/games?id=${clip.game_id}`, {
      headers: {
        'Client-Id': clientId,
        'Authorization': `Bearer ${token}`,
      },
    })
    if (gameRes.ok) {
      const gameJson = await gameRes.json()
      gameName = gameJson.data?.[0]?.name ?? ''
    }
  }

  return {
    id: clip.id,
    url: clip.url,
    title: clip.title,
    thumbnailUrl: clip.thumbnail_url,
    duration: clip.duration,
    broadcasterName: clip.broadcaster_name,
    viewCount: clip.view_count,
    gameId: clip.game_id,
    gameName,
    broadcasterId: clip.broadcaster_id,
    createdAt: clip.created_at,
  }
}

export interface TwitchChannelResult {
  login: string
  displayName: string
  profileImageUrl: string
}

export interface TwitchCategoryResult {
  id: string
  name: string
  boxArtUrl: string
}

export async function searchChannels(query: string): Promise<TwitchChannelResult[]> {
  if (!query.trim()) return []
  const clientId = process.env.TWITCH_CLIENT_ID!
  const token = await getAccessToken()
  const res = await fetch(
    `https://api.twitch.tv/helix/search/channels?query=${encodeURIComponent(query)}&first=8&live_only=false`,
    { headers: { 'Client-Id': clientId, 'Authorization': `Bearer ${token}` } }
  )
  if (!res.ok) return []
  const json = await res.json()
  return (json.data ?? []).map((c: { broadcaster_login: string; display_name: string; thumbnail_url: string }) => ({
    login: c.broadcaster_login,
    displayName: c.display_name,
    profileImageUrl: c.thumbnail_url,
  }))
}

export async function searchCategories(query: string): Promise<TwitchCategoryResult[]> {
  if (!query.trim()) return []
  const clientId = process.env.TWITCH_CLIENT_ID!
  const token = await getAccessToken()
  const res = await fetch(
    `https://api.twitch.tv/helix/search/categories?query=${encodeURIComponent(query)}&first=8`,
    { headers: { 'Client-Id': clientId, 'Authorization': `Bearer ${token}` } }
  )
  if (!res.ok) return []
  const json = await res.json()
  return (json.data ?? []).map((c: { id: string; name: string; box_art_url: string }) => ({
    id: c.id,
    name: c.name,
    boxArtUrl: c.box_art_url.replace('{width}', '52').replace('{height}', '72'),
  }))
}

export async function getAppAccessToken(): Promise<string> {
  const params = new URLSearchParams({
    client_id: process.env.TWITCH_CLIENT_ID!,
    client_secret: process.env.TWITCH_CLIENT_SECRET!,
    grant_type: 'client_credentials',
  })
  const res = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  })
  const json = await res.json()
  return json.access_token
}
