'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

const TOURNAMENT_SIZES = [4, 8, 16, 32, 64, 128]
const CLIPS_PER_USER_MAX = 4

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

export default function CreateLobbyForm() {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    tournamentSizeIdx: 1,
    clipsPerUser: 1,
    votingDuration: 60,
    clipCreatedAfter: '',
    clipCreatedBefore: '',
  })

  // Channel autocomplete
  const [channelQuery, setChannelQuery] = useState('')
  const [channelSuggestions, setChannelSuggestions] = useState<ChannelResult[]>([])
  const [selectedChannels, setSelectedChannels] = useState<ChannelResult[]>([])
  const [showChannelDropdown, setShowChannelDropdown] = useState(false)
  const channelDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const channelContainerRef = useRef<HTMLDivElement>(null)

  // Category autocomplete
  const [categoryQuery, setCategoryQuery] = useState('')
  const [categorySuggestions, setCategorySuggestions] = useState<CategoryResult[]>([])
  const [selectedCategory, setSelectedCategory] = useState<CategoryResult | null>(null)
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false)
  const categoryDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const categoryContainerRef = useRef<HTMLDivElement>(null)

  const tournamentSize = TOURNAMENT_SIZES[form.tournamentSizeIdx]

  // Debounced channel search
  useEffect(() => {
    if (channelDebounceRef.current) clearTimeout(channelDebounceRef.current)
    if (!channelQuery.trim()) {
      setChannelSuggestions([])
      return
    }
    channelDebounceRef.current = setTimeout(async () => {
      const res = await fetch(`/api/twitch/search-channels?q=${encodeURIComponent(channelQuery)}`)
      if (res.ok) {
        const data: ChannelResult[] = await res.json()
        setChannelSuggestions(data.filter((c) => !selectedChannels.some((s) => s.login === c.login)))
      }
    }, 300)
    return () => { if (channelDebounceRef.current) clearTimeout(channelDebounceRef.current) }
  }, [channelQuery, selectedChannels])

  // Debounced category search
  useEffect(() => {
    if (categoryDebounceRef.current) clearTimeout(categoryDebounceRef.current)
    if (!categoryQuery.trim()) {
      setCategorySuggestions([])
      return
    }
    categoryDebounceRef.current = setTimeout(async () => {
      const res = await fetch(`/api/twitch/search-categories?q=${encodeURIComponent(categoryQuery)}`)
      if (res.ok) {
        const data: CategoryResult[] = await res.json()
        setCategorySuggestions(data)
      }
    }, 300)
    return () => { if (categoryDebounceRef.current) clearTimeout(categoryDebounceRef.current) }
  }, [categoryQuery])

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (channelContainerRef.current && !channelContainerRef.current.contains(e.target as Node)) {
        setShowChannelDropdown(false)
      }
      if (categoryContainerRef.current && !categoryContainerRef.current.contains(e.target as Node)) {
        setShowCategoryDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function addChannel(channel: ChannelResult) {
    setSelectedChannels((prev) => [...prev, channel])
    setChannelQuery('')
    setChannelSuggestions([])
    setShowChannelDropdown(false)
  }

  function removeChannel(login: string) {
    setSelectedChannels((prev) => prev.filter((c) => c.login !== login))
  }

  function selectCategory(cat: CategoryResult) {
    setSelectedCategory(cat)
    setCategoryQuery(cat.name)
    setCategorySuggestions([])
    setShowCategoryDropdown(false)
  }

  function clearCategory() {
    setSelectedCategory(null)
    setCategoryQuery('')
  }

  async function handleSubmit() {
    setLoading(true)
    try {
      const res = await fetch('/api/lobbies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tournamentSize,
          clipsPerUser: form.clipsPerUser,
          categoryFilter: selectedCategory?.name || undefined,
          twitchCategoryId: selectedCategory?.id || undefined,
          votingDuration: form.votingDuration,
          allowedChannels: selectedChannels.map((c) => c.login),
          clipCreatedAfter: form.clipCreatedAfter
            ? new Date(form.clipCreatedAfter + 'T00:00:00').toISOString()
            : undefined,
          clipCreatedBefore: form.clipCreatedBefore
            ? new Date(form.clipCreatedBefore + 'T00:00:00').toISOString()
            : undefined,
        }),
      })
      const lobby = await res.json()
      if (res.ok) router.push(`/dashboard/lobby/${lobby.id}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-lg">
      {step === 1 && (
        <div className="space-y-8">
          <div>
            <h2 className="text-xl font-bold mb-1">Wie viele Clips sollen am Clipbattle teilnehmen?</h2>
            <p className="text-twitch-muted text-sm">Stelle die maximale Anzahl an Clips ein, die am Turnier teilnehmen sollen.</p>
          </div>

          <div className="space-y-2">
            <input
              type="range"
              min={0}
              max={TOURNAMENT_SIZES.length - 1}
              step={1}
              value={form.tournamentSizeIdx}
              onChange={(e) => setForm({ ...form, tournamentSizeIdx: Number(e.target.value) })}
              className="w-full accent-twitch-purple cursor-pointer"
            />
            <div className="flex justify-between text-sm">
              {TOURNAMENT_SIZES.map((s, i) => (
                <span
                  key={s}
                  className={i === form.tournamentSizeIdx ? 'text-white font-bold' : 'text-twitch-muted'}
                >
                  {s}
                </span>
              ))}
            </div>
          </div>

          <button onClick={() => setStep(2)} className="btn-primary">
            FORTFAHREN →
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-8">
          <div>
            <h2 className="text-xl font-bold mb-1">Wie viele Clips pro Spieler?</h2>
            <p className="text-twitch-muted text-sm">Stelle ein, wie viele Clips jeder Mitspieler maximal einreichen darf.</p>
          </div>

          <div className="space-y-2">
            <input
              type="range"
              min={1}
              max={CLIPS_PER_USER_MAX}
              step={1}
              value={form.clipsPerUser}
              onChange={(e) => setForm({ ...form, clipsPerUser: Number(e.target.value) })}
              className="w-full accent-twitch-purple cursor-pointer"
            />
            <div className="flex justify-between text-sm">
              {Array.from({ length: CLIPS_PER_USER_MAX }, (_, i) => i + 1).map((n) => (
                <span
                  key={n}
                  className={n === form.clipsPerUser ? 'text-white font-bold' : 'text-twitch-muted'}
                >
                  {n}
                </span>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-twitch-muted mb-2">Abstimmungs-Dauer</label>
            <select
              className="input"
              value={form.votingDuration}
              onChange={(e) => setForm({ ...form, votingDuration: Number(e.target.value) })}
            >
              <option value={30}>30 Sekunden</option>
              <option value={60}>1 Minute</option>
              <option value={120}>2 Minuten</option>
              <option value={180}>3 Minuten</option>
              <option value={300}>5 Minuten</option>
              <option value={600}>10 Minuten</option>
            </select>
          </div>

          <div className="flex gap-3">
            <button onClick={() => setStep(1)} className="btn-secondary">← Zurück</button>
            <button onClick={() => setStep(3)} className="btn-primary flex-1">FORTFAHREN →</button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold mb-1">Weitere Einstellungen</h2>
            <p className="text-twitch-muted text-sm">Diese Felder sind optional.</p>
          </div>

          <div className="space-y-4">
            {/* Category autocomplete */}
            <div ref={categoryContainerRef} className="relative">
              <label className="block text-sm font-medium text-twitch-muted mb-1">Thema / Kategorie</label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="z.B. Just Chatting"
                  className="input pr-8"
                  value={categoryQuery}
                  onChange={(e) => {
                    setCategoryQuery(e.target.value)
                    if (selectedCategory) setSelectedCategory(null)
                    setShowCategoryDropdown(true)
                  }}
                  onFocus={() => { if (categoryQuery) setShowCategoryDropdown(true) }}
                />
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={clearCategory}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-twitch-muted hover:text-white text-lg leading-none"
                  >
                    ×
                  </button>
                )}
              </div>
              {showCategoryDropdown && categorySuggestions.length > 0 && (
                <ul className="absolute z-20 mt-1 w-full bg-twitch-dark border border-white/10 rounded-lg shadow-lg overflow-hidden">
                  {categorySuggestions.map((cat) => (
                    <li key={cat.id}>
                      <button
                        type="button"
                        className="flex items-center gap-3 w-full px-3 py-2 hover:bg-white/10 text-left"
                        onMouseDown={(e) => { e.preventDefault(); selectCategory(cat) }}
                      >
                        <img src={cat.boxArtUrl} alt="" className="w-9 h-12 object-cover rounded flex-shrink-0" />
                        <span className="text-sm">{cat.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Channel autocomplete */}
            <div ref={channelContainerRef} className="relative">
              <label className="block text-sm font-medium text-twitch-muted mb-1">Erlaubte Channels</label>
              {selectedChannels.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {selectedChannels.map((ch) => (
                    <span key={ch.login} className="flex items-center gap-1 bg-twitch-purple/20 border border-twitch-purple/40 rounded-full pl-1 pr-2 py-0.5 text-sm">
                      <img src={ch.profileImageUrl} alt="" className="w-5 h-5 rounded-full object-cover" />
                      <span>{ch.displayName}</span>
                      <button
                        type="button"
                        className="text-twitch-muted hover:text-white ml-0.5 leading-none"
                        onClick={() => removeChannel(ch.login)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <input
                type="text"
                placeholder="Channel suchen…"
                className="input"
                value={channelQuery}
                onChange={(e) => { setChannelQuery(e.target.value); setShowChannelDropdown(true) }}
                onFocus={() => { if (channelQuery) setShowChannelDropdown(true) }}
              />
              {showChannelDropdown && channelSuggestions.length > 0 && (
                <ul className="absolute z-20 mt-1 w-full bg-twitch-dark border border-white/10 rounded-lg shadow-lg overflow-hidden">
                  {channelSuggestions.map((ch) => (
                    <li key={ch.login}>
                      <button
                        type="button"
                        className="flex items-center gap-3 w-full px-3 py-2 hover:bg-white/10 text-left"
                        onMouseDown={(e) => { e.preventDefault(); addChannel(ch) }}
                      >
                        <img src={ch.profileImageUrl} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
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
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-twitch-muted mb-1">Clips ab Datum</label>
                <input
                  type="date"
                  className="input [color-scheme:dark]"
                  value={form.clipCreatedAfter}
                  onChange={(e) => setForm({ ...form, clipCreatedAfter: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-twitch-muted mb-1">Clips bis Datum</label>
                <input
                  type="date"
                  className="input [color-scheme:dark]"
                  value={form.clipCreatedBefore}
                  onChange={(e) => setForm({ ...form, clipCreatedBefore: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button onClick={() => setStep(2)} className="btn-secondary">← Zurück</button>
            <button onClick={handleSubmit} disabled={loading} className="btn-primary flex-1">
              {loading ? 'Wird erstellt...' : '► LOBBY ERSTELLEN'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
