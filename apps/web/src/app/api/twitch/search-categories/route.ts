import { NextRequest, NextResponse } from 'next/server'
import { searchCategories } from '@/lib/twitch'

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q') ?? ''
  const results = await searchCategories(q)
  return NextResponse.json(results)
}
