'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function DeleteAccountButton() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleDelete() {
    if (!confirm('Account wirklich löschen? Alle deine Lobbies und Daten werden unwiderruflich gelöscht.')) return
    setLoading(true)
    try {
      const res = await fetch('/api/user', { method: 'DELETE' })
      if (res.ok) {
        router.push('/login')
      } else {
        const err = await res.json()
        alert(err.error ?? 'Fehler beim Löschen')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <button
      onClick={handleDelete}
      disabled={loading}
      className="text-sm px-4 py-2 rounded bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors disabled:opacity-50"
    >
      {loading ? 'Wird gelöscht...' : 'Account löschen'}
    </button>
  )
}
