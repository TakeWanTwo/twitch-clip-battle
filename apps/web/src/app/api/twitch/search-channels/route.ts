import { NextRequest, NextResponse } from 'next/server'
import { searchChannels } from '@/lib/twitch'

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q') ?? ''
  const results = await searchChannels(q)
  return NextResponse.json(results)
}
