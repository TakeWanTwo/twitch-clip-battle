import { prisma } from './prisma'

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export async function seedTournament(lobbyId: string) {
  const lobby = await prisma.lobby.findUnique({
    where: { id: lobbyId },
    include: { clips: { where: { isApproved: true } } },
  })

  if (!lobby) throw new Error('Lobby not found')

  const clips = shuffle(lobby.clips)
  // Use next power of 2 >= clip count, capped at lobby.tournamentSize
  const clipCount = clips.length
  const nextPow2 = Math.pow(2, Math.ceil(Math.log2(Math.max(clipCount, 2))))
  const size = Math.min(nextPow2, lobby.tournamentSize)
  const totalRounds = Math.log2(size)

  const tournament = await prisma.tournament.create({
    data: {
      lobbyId,
      totalRounds,
      currentRound: 1,
    },
  })

  // Create all matches for all rounds upfront
  const matchCreates = []
  for (let round = 1; round <= totalRounds; round++) {
    const matchesInRound = size / Math.pow(2, round)
    for (let idx = 0; idx < matchesInRound; idx++) {
      const isRound1 = round === 1
      const clip1 = isRound1 ? clips[idx * 2] : undefined
      const clip2 = isRound1 ? clips[idx * 2 + 1] : undefined

      matchCreates.push(
        prisma.match.create({
          data: {
            tournamentId: tournament.id,
            round,
            matchIndex: idx,
            status: 'PENDING',
            clip1Id: clip1?.id ?? null,
            clip2Id: clip2?.id ?? null,
          },
        })
      )
    }
  }

  await Promise.all(matchCreates)

  return tournament
}

export async function advanceTournament(matchId: string, winnerId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      tournament: true,
      votes: true,
    },
  })

  if (!match || match.status !== 'VOTING') throw new Error('Match not in voting state')

  await prisma.match.update({
    where: { id: matchId },
    data: { status: 'FINISHED', winnerId },
  })

  const { tournament } = match
  const nextMatchIndex = Math.floor(match.matchIndex / 2)
  const nextRound = match.round + 1

  if (nextRound > tournament.totalRounds) {
    // Tournament over
    await prisma.tournament.update({
      where: { id: tournament.id },
      data: { winnerId },
    })
    await prisma.lobby.update({
      where: { id: tournament.lobbyId },
      data: { status: 'FINISHED' },
    })
    return { done: true, winnerId }
  }

  // Propagate winner to next round
  const nextMatch = await prisma.match.findUnique({
    where: {
      tournamentId_round_matchIndex: {
        tournamentId: tournament.id,
        round: nextRound,
        matchIndex: nextMatchIndex,
      },
    },
  })

  if (!nextMatch) throw new Error('Next match not found')

  const isLeftSlot = match.matchIndex % 2 === 0
  await prisma.match.update({
    where: { id: nextMatch.id },
    data: isLeftSlot ? { clip1Id: winnerId } : { clip2Id: winnerId },
  })

  // Find next PENDING match in current round to activate
  const nextPending = await prisma.match.findFirst({
    where: {
      tournamentId: tournament.id,
      round: match.round,
      status: 'PENDING',
    },
    orderBy: { matchIndex: 'asc' },
  })

  if (nextPending) {
    // Still matches in this round
    await prisma.match.update({
      where: { id: nextPending.id },
      data: { status: 'PENDING' },
    })
    await prisma.tournament.update({
      where: { id: tournament.id },
      data: { currentRound: match.round },
    })
    return { done: false, nextMatchId: nextPending.id }
  }

  // All matches in this round done – activate first match of next round
  const firstNextRound = await prisma.match.findFirst({
    where: {
      tournamentId: tournament.id,
      round: nextRound,
      status: 'PENDING',
    },
    orderBy: { matchIndex: 'asc' },
  })

  if (firstNextRound) {
    await prisma.match.update({
      where: { id: firstNextRound.id },
      data: { status: 'PENDING' },
    })
    await prisma.tournament.update({
      where: { id: tournament.id },
      data: { currentRound: nextRound },
    })
    return { done: false, nextMatchId: firstNextRound.id }
  }

  return { done: false }
}

export function getVoteCounts(votes: { clipId: string }[], clip1Id: string, clip2Id: string) {
  const clip1Votes = votes.filter((v) => v.clipId === clip1Id).length
  const clip2Votes = votes.filter((v) => v.clipId === clip2Id).length
  const total = clip1Votes + clip2Votes
  return {
    clip1Votes,
    clip2Votes,
    clip1Pct: total === 0 ? 50 : Math.round((clip1Votes / total) * 100),
    clip2Pct: total === 0 ? 50 : Math.round((clip2Votes / total) * 100),
  }
}
