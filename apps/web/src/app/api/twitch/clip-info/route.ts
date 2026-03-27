import { NextRequest, NextResponse } from 'next/server'
import { extractClipSlug, fetchTwitchClip } from '@/lib/twitch'

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get('url')
  if (!url) return NextResponse.json({ error: 'Missing url' }, { status: 400 })

  const slug = extractClipSlug(url)
  if (!slug) return NextResponse.json({ error: 'Invalid Twitch clip URL' }, { status: 400 })

  const clip = await fetchTwitchClip(slug)
  if (!clip) return NextResponse.json({ error: 'Clip not found' }, { status: 404 })

  return NextResponse.json(clip)
}
