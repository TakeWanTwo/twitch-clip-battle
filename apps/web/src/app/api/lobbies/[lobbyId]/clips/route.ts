import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { extractClipSlug, fetchTwitchClip } from '@/lib/twitch'
import { emitToLobby } from '@/lib/realtime'
import { z } from 'zod'

const submitSchema = z.object({
  twitchUrl: z.string().url(),
  sessionId: z.string(),
})

export async function GET(req: NextRequest, { params }: { params: { lobbyId: string } }) {
  const clips = await prisma.clip.findMany({
    where: { lobbyId: params.lobbyId },
    include: {
      submittedBy: { select: { displayName: true } },
    },
    orderBy: { submittedAt: 'asc' },
  })
  return NextResponse.json(clips)
}

export async function POST(req: NextRequest, { params }: { params: { lobbyId: string } }) {
  const body = await req.json()
  const parsed = submitSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })

  const { twitchUrl, sessionId } = parsed.data

  const lobby = await prisma.lobby.findUnique({ where: { id: params.lobbyId } })
  if (!lobby) return NextResponse.json({ error: 'Lobby not found' }, { status: 404 })
  if (lobby.status !== 'WAITING') return NextResponse.json({ error: 'Submissions closed' }, { status: 400 })

  const member = await prisma.lobbyMember.findUnique({
    where: { lobbyId_sessionId: { lobbyId: params.lobbyId, sessionId } },
    include: { submittedClips: true },
  })
  if (!member) return NextResponse.json({ error: 'Not a member of this lobby' }, { status: 403 })

  if (member.submittedClips.length >= lobby.clipsPerUser) {
    return NextResponse.json(
      { error: `Limit: ${lobby.clipsPerUser} clip(s) per user` },
      { status: 400 }
    )
  }

  const slug = extractClipSlug(twitchUrl)
  if (!slug) return NextResponse.json({ error: 'Invalid Twitch clip URL' }, { status: 400 })

  // Check duplicate
  const existing = await prisma.clip.findFirst({
    where: { lobbyId: params.lobbyId, clipId: slug },
  })
  if (existing) return NextResponse.json({ error: 'Clip already submitted' }, { status: 409 })

  const clipData = await fetchTwitchClip(slug)
  if (!clipData) return NextResponse.json({ error: 'Clip not found on Twitch' }, { status: 404 })

  // Category filter check
  if (lobby.twitchCategoryId && clipData.gameId !== lobby.twitchCategoryId) {
    return NextResponse.json(
      { error: `Only clips from "${lobby.categoryFilter}" are allowed` },
      { status: 400 }
    )
  }

  // Allowed channels check
  if (lobby.allowedChannels) {
    const allowedList = lobby.allowedChannels.split(',').map((c) => c.trim()).filter(Boolean)
    if (allowedList.length > 0 && !allowedList.map((c) => c.toLowerCase()).includes(clipData.broadcasterName.toLowerCase())) {
      return NextResponse.json(
        { error: `Nur Clips von folgenden Channels erlaubt: ${allowedList.join(', ')}` },
        { status: 400 }
      )
    }
  }

  // Date range check
  if (clipData.createdAt) {
    const clipDate = new Date(clipData.createdAt)
    if (lobby.clipCreatedAfter && clipDate < lobby.clipCreatedAfter) {
      return NextResponse.json(
        { error: `Nur Clips erlaubt, die nach ${lobby.clipCreatedAfter.toISOString().split('T')[0]} erstellt wurden` },
        { status: 400 }
      )
    }
    if (lobby.clipCreatedBefore && clipDate > lobby.clipCreatedBefore) {
      return NextResponse.json(
        { error: `Nur Clips erlaubt, die vor ${lobby.clipCreatedBefore.toISOString().split('T')[0]} erstellt wurden` },
        { status: 400 }
      )
    }
  }

  const clip = await prisma.clip.create({
    data: {
      lobbyId: params.lobbyId,
      submittedById: member.id,
      twitchUrl,
      clipId: slug,
      title: clipData.title,
      thumbnailUrl: clipData.thumbnailUrl,
      duration: clipData.duration,
      broadcasterName: clipData.broadcasterName,
      viewCount: clipData.viewCount,
      categoryName: clipData.gameName || null,
      clipCreatedAt: clipData.createdAt ? new Date(clipData.createdAt) : null,
    },
  })

  await emitToLobby(lobby.code, 'lobby:clip-submitted', {
    clip: {
      id: clip.id,
      twitchUrl: clip.twitchUrl,
      clipId: clip.clipId,
      title: clip.title,
      thumbnailUrl: clip.thumbnailUrl,
      duration: clip.duration,
      broadcasterName: clip.broadcasterName,
      categoryName: clip.categoryName,
    },
  })

  return NextResponse.json(clip, { status: 201 })
}
