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

export async function fetchTwitchClip(slug: string): Promise<TwitchClipData | null> {
  const clientId = process.env.TWITCH_CLIENT_ID!
  const accessToken = process.env.TWITCH_APP_ACCESS_TOKEN!

  const res = await fetch(`https://api.twitch.tv/helix/clips?id=${slug}`, {
    headers: {
      'Client-Id': clientId,
      'Authorization': `Bearer ${accessToken}`,
    },
  })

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
        'Authorization': `Bearer ${accessToken}`,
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
  }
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
