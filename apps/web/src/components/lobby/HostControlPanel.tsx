'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { io } from 'socket.io-client'
import type { Clip } from '@prisma/client'

interface ClipWithSubmitter extends Clip {
  submittedBy: { displayName: string }
}

interface ChannelResult {
  login: string
  displayName: string
  profileImageUrl: string
}

interface CategoryResult {
  id: string
  name: string
  boxArtUrl: string
}

interface Props {
  lobby: {
    id: string
    code: string
    status: string
    tournamentSize: number
    clipsPerUser: number
    categoryFilter: string | null
    twitchCategoryId: string | null
    votingDuration: number
    allowedChannels: string | null
    clipCreatedAfter: string | null
    clipCreatedBefore: string | null
    _count: { members: number }
    clips: ClipWithSubmitter[]
    tournament: {
      currentRound: number
      totalRounds: number
      winnerId: string | null
      winner: Clip | null
      matches: {
        id: string
        round: number
        matchIndex: number
        status: string
        clip1: Clip | null
        clip2: Clip | null
        winner: Clip | null
      }[]
    } | null
  }
  joinUrl: string
  hostDisplayName: string
}

function getRoundName(round: number, totalRounds: number): string {
  const fromEnd = totalRounds - round
  if (fromEnd === 0) return 'Finale'
  if (fromEnd === 1) return 'Halbfinale'
  if (fromEnd === 2) return 'Viertelfinale'
  return `Runde ${round}`
}

function CoinflipOverlay({ side, onClose }: { side: 'LINKS' | 'RECHTS'; onClose: () => void }) {
  const [label, setLabel] = useState('')
  const [squished, setSquished] = useState(false)
  const [done, setDone] = useState(false)
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose }, [onClose])

  useEffect(() => {
    const delays = [50, 65, 85, 110, 140, 175, 215, 260]
    const timeouts: ReturnType<typeof setTimeout>[] = []
    let accumulated = 100
    for (let i = 0; i < delays.length; i++) {
      const lbl = i % 2 === 0 ? 'LINKS' : 'RECHTS'
      timeouts.push(setTimeout(() => setSquished(true), accumulated))
      accumulated += 40
      const capturedLbl = lbl
      timeouts.push(setTimeout(() => { setLabel(capturedLbl); setSquished(false) }, accumulated))
      accumulated += delays[i]
    }
    timeouts.push(setTimeout(() => setSquished(true), accumulated))
    accumulated += 40
    timeouts.push(setTimeout(() => { setLabel(side); setSquished(false) }, accumulated))
    accumulated += 150
    timeouts.push(setTimeout(() => setDone(true), accumulated))
    accumulated += 2500
    timeouts.push(setTimeout(() => onCloseRef.current(), accumulated))
    return () => timeouts.forEach(clearTimeout)
  }, [side])

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50 bg-black/70"
      onClick={done ? () => onCloseRef.current() : undefined}
    >
      <div className="relative">
        <div
          className="w-52 h-52 rounded-full bg-twitch-purple flex items-center justify-center shadow-2xl"
          style={{
            transform: squished ? 'scaleX(0.08)' : 'scaleX(1)',
            transition: `transform ${squished ? 40 : 60}ms ease-in-out`,
          }}
        >
          <span className="text-4xl font-black text-white select-none">{label}</span>
        </div>
        {done && (
          <button
            onClick={(e) => { e.stopPropagation(); onCloseRef.current() }}
            className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-gray-700 hover:bg-gray-600 flex items-center justify-center text-white font-bold text-lg leading-none"
          >
            ×
          </button>
        )}
      </div>
    </div>
  )
}

const TOURNAMENT_SIZES = [4, 8, 16, 32, 64, 128]

function toDateInput(val: string | null | undefined): string {
  if (!val) return ''
  try { return new Date(val).toISOString().split('T')[0] } catch { return '' }
}

export default function HostControlPanel({ lobby, joinUrl, hostDisplayName }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [codeVisible, setCodeVisible] = useState(false)
  const [liveCounts, setLiveCounts] = useState<{ c1: number; c2: number } | null>(null)
  const [coinflipData, setCoinflipData] = useState<{ side: 'LINKS' | 'RECHTS' } | null>(null)
  const coinflipShowingRef = useRef(false)

  // Host clip submission
  const [hostSessionId, setHostSessionId] = useState<string | null>(null)
  const [clipUrl, setClipUrl] = useState('')
  const [clipSubmitting, setClipSubmitting] = useState(false)
  const [clipError, setClipError] = useState('')

  // Settings
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [settingsForm, setSettingsForm] = useState({
    tournamentSize: lobby.tournamentSize,
    clipsPerUser: lobby.clipsPerUser,
    votingDuration: lobby.votingDuration,
    clipCreatedAfter: toDateInput(lobby.clipCreatedAfter),
    clipCreatedBefore: toDateInput(lobby.clipCreatedBefore),
  })

  // Settings: category autocomplete
  const [settingsCategoryQuery, setSettingsCategoryQuery] = useState(lobby.categoryFilter ?? '')
  const [settingsCategory, setSettingsCategory] = useState<CategoryResult | null>(
    lobby.categoryFilter ? { id: lobby.twitchCategoryId ?? '', name: lobby.categoryFilter, boxArtUrl: '' } : null
  )
  const [settingsCategorySuggestions, setSettingsCategorySuggestions] = useState<CategoryResult[]>([])
  const [showSettingsCategoryDropdown, setShowSettingsCategoryDropdown] = useState(false)
  const settingsCategoryDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const settingsCategoryContainerRef = useRef<HTMLDivElement>(null)

  // Settings: channel autocomplete
  const [settingsChannelQuery, setSettingsChannelQuery] = useState('')
  const [settingsChannels, setSettingsChannels] = useState<ChannelResult[]>(
    (lobby.allowedChannels ?? '').split(',').filter(Boolean).map((login) => ({
      login: login.trim(),
      displayName: login.trim(),
      profileImageUrl: '',
    }))
  )
  const [settingsChannelSuggestions, setSettingsChannelSuggestions] = useState<ChannelResult[]>([])
  const [showSettingsChannelDropdown, setShowSettingsChannelDropdown] = useState(false)
  const settingsChannelDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const settingsChannelContainerRef = useRef<HTMLDivElement>(null)

  const approvedClips = lobby.clips.filter((c) => c.isApproved)
  const currentMatch = lobby.tournament?.matches.find((m) => m.status === 'VOTING')
  const pendingMatch = lobby.tournament?.matches.find(
    (m) => m.status === 'PENDING' && m.clip1 !== null && m.clip2 !== null
  )
  const displayMatch = currentMatch ?? pendingMatch
  const isVoting = displayMatch?.status === 'VOTING'
  const matchesInRound = lobby.tournament?.matches.filter(m => m.round === displayMatch?.round).length ?? 1
  const totalVotes = (liveCounts?.c1 ?? 0) + (liveCounts?.c2 ?? 0)
  const c1Pct = totalVotes > 0 ? Math.round(((liveCounts?.c1 ?? 0) / totalVotes) * 100) : 50
  const c2Pct = totalVotes > 0 ? Math.round(((liveCounts?.c2 ?? 0) / totalVotes) * 100) : 50

  // Auto-join the lobby as host
  useEffect(() => {
    if (lobby.status !== 'WAITING') return
    const storedLobby = localStorage.getItem('tcb_lobby_id')
    const storedSession = localStorage.getItem('tcb_session')
    if (storedLobby === lobby.id && storedSession) { setHostSessionId(storedSession); return }
    fetch(`/api/lobbies/${lobby.id}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: hostDisplayName, ...(storedSession ? { sessionId: storedSession } : {}) }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.sessionId) {
          localStorage.setItem('tcb_session', data.sessionId)
          localStorage.setItem('tcb_lobby_id', lobby.id)
          setHostSessionId(data.sessionId)
        }
      })
      .catch(() => {})
  }, [lobby.id, lobby.status, hostDisplayName])

  // Socket (active state)
  useEffect(() => {
    if (lobby.status !== 'ACTIVE') return
    const sessionId = typeof window !== 'undefined' ? localStorage.getItem('tcb_session') ?? '' : ''
    const socket = io(process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:3001')
    socket.on('connect', () => { socket.emit('join-lobby', { lobbyCode: lobby.code, sessionToken: sessionId }) })
    socket.on('vote:updated', ({ clip1Votes, clip2Votes }: { matchId: string; clip1Votes: number; clip2Votes: number }) => {
      setLiveCounts({ c1: clip1Votes, c2: clip2Votes })
    })
    socket.on('match:started', () => { setLiveCounts(null); router.refresh() })
    socket.on('match:finished', () => { if (!coinflipShowingRef.current) router.refresh() })
    return () => { socket.disconnect() }
  }, [lobby.status, lobby.code])

  // Settings: category debounce
  useEffect(() => {
    if (settingsCategoryDebounceRef.current) clearTimeout(settingsCategoryDebounceRef.current)
    if (!settingsCategoryQuery.trim()) { setSettingsCategorySuggestions([]); return }
    settingsCategoryDebounceRef.current = setTimeout(async () => {
      const res = await fetch(`/api/twitch/search-categories?q=${encodeURIComponent(settingsCategoryQuery)}`)
      if (res.ok) setSettingsCategorySuggestions(await res.json())
    }, 300)
    return () => { if (settingsCategoryDebounceRef.current) clearTimeout(settingsCategoryDebounceRef.current) }
  }, [settingsCategoryQuery])

  // Settings: channel debounce
  useEffect(() => {
    if (settingsChannelDebounceRef.current) clearTimeout(settingsChannelDebounceRef.current)
    if (!settingsChannelQuery.trim()) { setSettingsChannelSuggestions([]); return }
    settingsChannelDebounceRef.current = setTimeout(async () => {
      const res = await fetch(`/api/twitch/search-channels?q=${encodeURIComponent(settingsChannelQuery)}`)
      if (res.ok) {
        const data: ChannelResult[] = await res.json()
        setSettingsChannelSuggestions(data.filter((c) => !settingsChannels.some((s) => s.login === c.login)))
      }
    }, 300)
    return () => { if (settingsChannelDebounceRef.current) clearTimeout(settingsChannelDebounceRef.current) }
  }, [settingsChannelQuery, settingsChannels])

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (settingsCategoryContainerRef.current && !settingsCategoryContainerRef.current.contains(e.target as Node))
        setShowSettingsCategoryDropdown(false)
      if (settingsChannelContainerRef.current && !settingsChannelContainerRef.current.contains(e.target as Node))
        setShowSettingsChannelDropdown(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  async function copyJoinLink() {
    await navigator.clipboard.writeText(joinUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function startTournament() {
    if (!confirm(`Turnier mit ${approvedClips.length} Clips starten?`)) return
    setLoading(true)
    try {
      const res = await fetch(`/api/lobbies/${lobby.id}/tournament`, { method: 'POST' })
      if (res.ok) router.refresh()
      else { const d = await res.json(); alert(d.error) }
    } finally { setLoading(false) }
  }

  async function startVoting(matchId: string) {
    setLoading(true)
    try {
      await fetch(`/api/lobbies/${lobby.id}/matches/${matchId}/start-voting`, { method: 'POST' })
      router.refresh()
    } finally { setLoading(false) }
  }

  async function selectWinner(winnerId: string) {
    setLoading(true)
    try {
      const res = await fetch(`/api/lobbies/${lobby.id}/tournament/advance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ winnerId }),
      })
      if (res.ok) router.refresh()
    } finally { setLoading(false) }
  }

  async function triggerCoinflip() {
    if (!currentMatch) return
    coinflipShowingRef.current = true
    setLoading(true)
    try {
      const res = await fetch(`/api/lobbies/${lobby.id}/coinflip`, { method: 'POST' })
      if (res.ok) {
        const data = await res.json()
        setCoinflipData({ side: data.winnerId === currentMatch.clip1?.id ? 'LINKS' : 'RECHTS' })
      } else { coinflipShowingRef.current = false }
    } catch { coinflipShowingRef.current = false }
    finally { setLoading(false) }
  }

  function handleCoinflipClose() {
    setCoinflipData(null)
    coinflipShowingRef.current = false
    router.refresh()
  }

  async function removeClip(clipId: string) {
    await fetch(`/api/lobbies/${lobby.id}/clips/${clipId}`, { method: 'DELETE' })
    router.refresh()
  }

  async function toggleApproval(clipId: string, current: boolean) {
    await fetch(`/api/lobbies/${lobby.id}/clips/${clipId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isApproved: !current }),
    })
    router.refresh()
  }

  async function submitClip() {
    if (!clipUrl.trim() || !hostSessionId) return
    setClipSubmitting(true)
    setClipError('')
    try {
      const res = await fetch(`/api/lobbies/${lobby.id}/clips`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ twitchUrl: clipUrl.trim(), sessionId: hostSessionId }),
      })
      const data = await res.json()
      if (!res.ok) setClipError(data.error ?? 'Fehler beim Einreichen')
      else { setClipUrl(''); router.refresh() }
    } finally { setClipSubmitting(false) }
  }

  async function deleteLobby() {
    if (!confirm('Spiel wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.')) return
    const res = await fetch(`/api/lobbies/${lobby.id}`, { method: 'DELETE' })
    if (res.ok) router.push('/dashboard')
  }

  async function saveSettings() {
    setSettingsSaving(true)
    try {
      const res = await fetch(`/api/lobbies/${lobby.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tournamentSize: settingsForm.tournamentSize,
          clipsPerUser: settingsForm.clipsPerUser,
          votingDuration: settingsForm.votingDuration,
          categoryFilter: settingsCategory?.name ?? null,
          twitchCategoryId: settingsCategory?.id || null,
          allowedChannels: settingsChannels.map((c) => c.login),
          clipCreatedAfter: settingsForm.clipCreatedAfter
            ? new Date(settingsForm.clipCreatedAfter + 'T00:00:00').toISOString()
            : null,
          clipCreatedBefore: settingsForm.clipCreatedBefore
            ? new Date(settingsForm.clipCreatedBefore + 'T00:00:00').toISOString()
            : null,
        }),
      })
      if (res.ok) router.refresh()
    } finally { setSettingsSaving(false) }
  }

  return (
    <>
      {coinflipData && <CoinflipOverlay side={coinflipData.side} onClose={handleCoinflipClose} />}

      {/* WAITING */}
      {lobby.status === 'WAITING' && (
        <div className="flex gap-6 items-start">
          {/* Left */}
          <div className="flex-1 space-y-5">
            {/* Code card */}
            <div className="card text-center py-8">
              <p className="text-xs font-medium text-twitch-muted uppercase tracking-widest mb-2">Spiel-Code</p>
              <div className="text-6xl font-black font-mono tracking-widest text-white mb-1">
                {codeVisible ? lobby.code : '••••••••'}
              </div>
              <button
                onClick={() => setCodeVisible((v) => !v)}
                className="text-xs text-twitch-muted hover:text-white mb-5 inline-flex items-center gap-1 transition-colors"
              >
                {codeVisible ? '▪ Ausblenden' : '👁 Code anzeigen'}
              </button>
              <div className="flex justify-center">
                <button onClick={copyJoinLink} className="btn-primary inline-flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  {copied ? 'Kopiert!' : 'SPIEL-LINK KOPIEREN'}
                </button>
              </div>
              <p className="text-twitch-muted text-sm mt-4">{lobby._count.members} Zuschauer beigetreten</p>
            </div>

            {/* Settings card — always editable */}
            <div className="card">
              <p className="text-xs font-medium text-twitch-muted uppercase tracking-widest mb-4">Einstellungen</p>
              <div className="space-y-4">

                {/* Tournament size slider */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs text-twitch-muted">Turniergröße</label>
                    <span className="text-sm font-bold">{settingsForm.tournamentSize} Clips</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={TOURNAMENT_SIZES.length - 1}
                    step={1}
                    value={TOURNAMENT_SIZES.indexOf(settingsForm.tournamentSize)}
                    onChange={(e) => setSettingsForm({ ...settingsForm, tournamentSize: TOURNAMENT_SIZES[Number(e.target.value)] })}
                    className="w-full accent-twitch-purple cursor-pointer"
                  />
                  <div className="flex justify-between text-xs text-twitch-muted mt-0.5">
                    {TOURNAMENT_SIZES.map((s) => <span key={s}>{s}</span>)}
                  </div>
                </div>

                {/* Clips per user slider */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs text-twitch-muted">Clips pro User</label>
                    <span className="text-sm font-bold">{settingsForm.clipsPerUser}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={4}
                    step={1}
                    value={settingsForm.clipsPerUser}
                    onChange={(e) => setSettingsForm({ ...settingsForm, clipsPerUser: Number(e.target.value) })}
                    className="w-full accent-twitch-purple cursor-pointer"
                  />
                  <div className="flex justify-between text-xs text-twitch-muted mt-0.5">
                    {[1, 2, 3, 4].map((n) => <span key={n}>{n}</span>)}
                  </div>
                </div>

                {/* Voting duration */}
                <div>
                  <label className="block text-xs text-twitch-muted mb-1">Abstimmungs-Dauer</label>
                  <select
                    className="input text-sm"
                    value={settingsForm.votingDuration}
                    onChange={(e) => setSettingsForm({ ...settingsForm, votingDuration: Number(e.target.value) })}
                  >
                    <option value={30}>30 Sekunden</option>
                    <option value={60}>1 Minute</option>
                    <option value={120}>2 Minuten</option>
                    <option value={180}>3 Minuten</option>
                    <option value={300}>5 Minuten</option>
                    <option value={600}>10 Minuten</option>
                  </select>
                </div>

                {/* Category autocomplete */}
                <div ref={settingsCategoryContainerRef} className="relative">
                  <label className="block text-xs text-twitch-muted mb-1">Thema / Kategorie</label>
                  <div className="relative">
                    <input
                      type="text"
                      className="input text-sm pr-8"
                      placeholder="z.B. Just Chatting"
                      value={settingsCategoryQuery}
                      onChange={(e) => {
                        setSettingsCategoryQuery(e.target.value)
                        if (settingsCategory) setSettingsCategory(null)
                        setShowSettingsCategoryDropdown(true)
                      }}
                      onFocus={() => { if (settingsCategoryQuery) setShowSettingsCategoryDropdown(true) }}
                    />
                    {settingsCategory && (
                      <button
                        type="button"
                        onClick={() => { setSettingsCategory(null); setSettingsCategoryQuery('') }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-twitch-muted hover:text-white text-lg leading-none"
                      >×</button>
                    )}
                  </div>
                  {showSettingsCategoryDropdown && settingsCategorySuggestions.length > 0 && (
                    <ul className="absolute z-20 mt-1 w-full bg-twitch-dark border border-white/10 rounded-lg shadow-lg overflow-hidden">
                      {settingsCategorySuggestions.map((cat) => (
                        <li key={cat.id}>
                          <button
                            type="button"
                            className="flex items-center gap-3 w-full px-3 py-2 hover:bg-white/10 text-left"
                            onMouseDown={(e) => {
                              e.preventDefault()
                              setSettingsCategory(cat)
                              setSettingsCategoryQuery(cat.name)
                              setSettingsCategorySuggestions([])
                              setShowSettingsCategoryDropdown(false)
                            }}
                          >
                            {cat.boxArtUrl && <img src={cat.boxArtUrl} alt="" className="w-9 h-12 object-cover rounded flex-shrink-0" />}
                            <span className="text-sm">{cat.name}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Channel autocomplete */}
                <div ref={settingsChannelContainerRef} className="relative">
                  <label className="block text-xs text-twitch-muted mb-1">Erlaubte Channels</label>
                  {settingsChannels.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {settingsChannels.map((ch) => (
                        <span key={ch.login} className="flex items-center gap-1 bg-twitch-purple/20 border border-twitch-purple/40 rounded-full pl-2 pr-2 py-0.5 text-xs">
                          {ch.profileImageUrl && <img src={ch.profileImageUrl} alt="" className="w-4 h-4 rounded-full object-cover" />}
                          <span>{ch.displayName}</span>
                          <button
                            type="button"
                            className="text-twitch-muted hover:text-white ml-0.5"
                            onClick={() => setSettingsChannels((prev) => prev.filter((c) => c.login !== ch.login))}
                          >×</button>
                        </span>
                      ))}
                    </div>
                  )}
                  <input
                    type="text"
                    className="input text-sm"
                    placeholder="Channel suchen…"
                    value={settingsChannelQuery}
                    onChange={(e) => { setSettingsChannelQuery(e.target.value); setShowSettingsChannelDropdown(true) }}
                    onFocus={() => { if (settingsChannelQuery) setShowSettingsChannelDropdown(true) }}
                  />
                  {showSettingsChannelDropdown && settingsChannelSuggestions.length > 0 && (
                    <ul className="absolute z-20 mt-1 w-full bg-twitch-dark border border-white/10 rounded-lg shadow-lg overflow-hidden">
                      {settingsChannelSuggestions.map((ch) => (
                        <li key={ch.login}>
                          <button
                            type="button"
                            className="flex items-center gap-3 w-full px-3 py-2 hover:bg-white/10 text-left"
                            onMouseDown={(e) => {
                              e.preventDefault()
                              setSettingsChannels((prev) => [...prev, ch])
                              setSettingsChannelQuery('')
                              setSettingsChannelSuggestions([])
                              setShowSettingsChannelDropdown(false)
                            }}
                          >
                            <img src={ch.profileImageUrl} alt="" className="w-7 h-7 rounded-full object-cover flex-shrink-0" />
                            <div className="min-w-0">
                              <div className="text-sm font-medium truncate">{ch.displayName}</div>
                              <div className="text-xs text-twitch-muted truncate">{ch.login}</div>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Date range */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-twitch-muted mb-1">Clips ab Datum</label>
                    <input
                      type="date"
                      className="input text-sm [color-scheme:dark]"
                      value={settingsForm.clipCreatedAfter}
                      onChange={(e) => setSettingsForm({ ...settingsForm, clipCreatedAfter: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-twitch-muted mb-1">Clips bis Datum</label>
                    <input
                      type="date"
                      className="input text-sm [color-scheme:dark]"
                      value={settingsForm.clipCreatedBefore}
                      onChange={(e) => setSettingsForm({ ...settingsForm, clipCreatedBefore: e.target.value })}
                    />
                  </div>
                </div>

                <button onClick={saveSettings} disabled={settingsSaving} className="btn-primary w-full text-sm">
                  {settingsSaving ? '...' : 'Einstellungen speichern'}
                </button>

                <button
                  onClick={deleteLobby}
                  className="w-full text-sm py-2 rounded-lg border border-red-500/40 text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  Spiel löschen
                </button>
              </div>
            </div>
          </div>

          {/* Right: clip sidebar */}
          <div className="w-80 flex flex-col">
            <div className="card flex flex-col" style={{ maxHeight: 'calc(100vh - 200px)' }}>
              <div className="flex items-center justify-between mb-4 shrink-0">
                <h2 className="font-bold text-sm">
                  Eingereichte Clips{' '}
                  <span className="text-twitch-purple">{approvedClips.length}</span>
                  <span className="text-twitch-muted">/{lobby.tournamentSize}</span>
                </h2>
              </div>

              {/* Host clip submission */}
              <div className="mb-4 shrink-0">
                <div className="flex gap-2">
                  <input
                    type="text"
                    className="input text-sm py-1.5 flex-1"
                    placeholder="Twitch Clip URL einreichen…"
                    value={clipUrl}
                    onChange={(e) => { setClipUrl(e.target.value); setClipError('') }}
                    onKeyDown={(e) => { if (e.key === 'Enter') submitClip() }}
                    disabled={!hostSessionId || clipSubmitting}
                  />
                  <button
                    onClick={submitClip}
                    disabled={!clipUrl.trim() || !hostSessionId || clipSubmitting}
                    className="btn-primary text-sm px-3 py-1.5 shrink-0"
                  >
                    {clipSubmitting ? '…' : '+'}
                  </button>
                </div>
                {clipError && <p className="text-red-400 text-xs mt-1">{clipError}</p>}
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 min-h-0">
                {lobby.clips.length === 0 ? (
                  <p className="text-twitch-muted text-sm text-center py-8">
                    Noch keine Clips.<br />Teile den Spiel-Link!
                  </p>
                ) : (
                  lobby.clips.map((clip) => (
                    <div
                      key={clip.id}
                      className={`flex items-center gap-2 p-2 rounded-lg border transition-colors ${
                        clip.isApproved ? 'border-twitch-border' : 'border-red-500/30 opacity-60'
                      }`}
                    >
                      <img src={clip.thumbnailUrl} alt="" className="w-16 h-9 object-cover rounded shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate">{clip.title}</p>
                        <p className="text-twitch-muted text-xs truncate">
                          {clip.broadcasterName} · {clip.submittedBy.displayName}
                        </p>
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        <button
                          onClick={() => toggleApproval(clip.id, clip.isApproved)}
                          className={`text-xs px-2 py-0.5 rounded font-mono ${
                            clip.isApproved
                              ? 'bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30'
                              : 'bg-green-500/20 text-green-400 hover:bg-green-500/30'
                          }`}
                        >
                          {clip.isApproved ? '✗' : '✓'}
                        </button>
                        <button
                          onClick={() => removeClip(clip.id)}
                          className="text-xs px-2 py-0.5 rounded bg-red-500/20 text-red-400 hover:bg-red-500/30"
                        >
                          🗑
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {approvedClips.length >= 2 && (
                <div className="pt-4 shrink-0 border-t border-twitch-border mt-4">
                  <button onClick={startTournament} disabled={loading} className="btn-primary w-full">
                    {loading ? 'Starte...' : '► SPIEL STARTEN'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE */}
      {lobby.tournament && lobby.status === 'ACTIVE' && (
        <div>
          {displayMatch ? (
            <div className="flex gap-4 items-start">
              <div className="flex-1 flex flex-col gap-3">
                <div className="card flex flex-col">
                  <div className="aspect-video mb-3 rounded-lg overflow-hidden bg-black">
                    <iframe
                      src={`https://clips.twitch.tv/embed?clip=${displayMatch.clip1?.clipId}&parent=${typeof window !== 'undefined' ? window.location.hostname : 'localhost'}&autoplay=false`}
                      className="w-full h-full"
                      allowFullScreen
                    />
                  </div>
                  <p className="font-bold text-sm truncate">{displayMatch.clip1?.title}</p>
                  <p className="text-twitch-muted text-xs">{displayMatch.clip1?.broadcasterName}</p>
                </div>
                {isVoting && (
                  <p className="text-center font-bold text-twitch-purple text-sm">
                    {liveCounts?.c1 ?? 0} Stimmen ({c1Pct}%)
                  </p>
                )}
                {isVoting && (
                  <button onClick={() => selectWinner(displayMatch.clip1?.id!)} disabled={loading} className="btn-secondary w-full text-sm">
                    CLIP AUSWÄHLEN
                  </button>
                )}
              </div>

              <div className="w-44 flex flex-col items-center gap-4 pt-4">
                <div className="text-center">
                  <p className="font-bold text-lg">{getRoundName(lobby.tournament.currentRound, lobby.tournament.totalRounds)}</p>
                  <p className="text-twitch-muted text-sm">Battle {(displayMatch.matchIndex ?? 0) + 1} / {matchesInRound}</p>
                </div>
                <button
                  onClick={triggerCoinflip}
                  disabled={loading || !isVoting}
                  title="Coinflip — zufälliger Gewinner"
                  className="p-3 rounded-full border border-twitch-border hover:border-twitch-purple disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-xl"
                >🪙</button>
                {!isVoting && pendingMatch && (
                  <button onClick={() => startVoting(pendingMatch.id)} disabled={loading} className="btn-primary text-sm w-full text-center">
                    ABSTIMMUNG<br />STARTEN
                  </button>
                )}
                {isVoting && (
                  <div className="text-center">
                    <p className="text-twitch-muted text-xs mb-1">Abstimmung läuft</p>
                    <p className="font-bold text-2xl text-twitch-purple">{totalVotes}</p>
                    <p className="text-twitch-muted text-xs">Votes</p>
                  </div>
                )}
              </div>

              <div className="flex-1 flex flex-col gap-3">
                <div className="card flex flex-col">
                  <div className="aspect-video mb-3 rounded-lg overflow-hidden bg-black">
                    <iframe
                      src={`https://clips.twitch.tv/embed?clip=${displayMatch.clip2?.clipId}&parent=${typeof window !== 'undefined' ? window.location.hostname : 'localhost'}&autoplay=false`}
                      className="w-full h-full"
                      allowFullScreen
                    />
                  </div>
                  <p className="font-bold text-sm truncate">{displayMatch.clip2?.title}</p>
                  <p className="text-twitch-muted text-xs">{displayMatch.clip2?.broadcasterName}</p>
                </div>
                {isVoting && (
                  <p className="text-center font-bold text-twitch-purple text-sm">
                    {liveCounts?.c2 ?? 0} Stimmen ({c2Pct}%)
                  </p>
                )}
                {isVoting && (
                  <button onClick={() => selectWinner(displayMatch.clip2?.id!)} disabled={loading} className="btn-secondary w-full text-sm">
                    CLIP AUSWÄHLEN
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="card text-center py-12">
              <div className="w-2 h-2 bg-yellow-400 rounded-full animate-pulse mx-auto mb-3" />
              <p className="text-twitch-muted">Warte auf nächstes Match...</p>
            </div>
          )}
        </div>
      )}

      {/* FINISHED */}
      {lobby.status === 'FINISHED' && lobby.tournament?.winner && (
        <div className="card text-center border-twitch-purple max-w-md mx-auto py-10">
          <div className="text-5xl mb-4">🏆</div>
          <h2 className="text-2xl font-black mb-4">Champion!</h2>
          <img src={lobby.tournament.winner.thumbnailUrl} alt="" className="w-full rounded-xl mb-4" />
          <p className="text-xl font-bold">{lobby.tournament.winner.title}</p>
          <p className="text-twitch-muted mt-1">{lobby.tournament.winner.broadcasterName}</p>
          <a
            href={`https://clips.twitch.tv/${lobby.tournament.winner.clipId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary inline-block mt-5"
          >
            Clip ansehen
          </a>
        </div>
      )}
    </>
  )
}
