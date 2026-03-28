import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'
import cors from 'cors'
import crypto from 'crypto'
import type { ServerToClientEvents, ClientToServerEvents } from '@tcb/shared'
import { setupChatBot, joinChannel, leaveChannel } from './twurple/client'

const app = express()
const httpServer = createServer(app)

const corsOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:3000').split(',')

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: corsOrigins,
    methods: ['GET', 'POST'],
  },
})

app.use(cors({ origin: corsOrigins }))
app.use(express.json())

// ─── Internal API (called by Next.js) ────────────────────────────────────────

function validateSecret(req: express.Request, res: express.Response): boolean {
  const secret = req.headers['x-internal-secret']
  const expected = process.env.INTERNAL_SECRET ?? ''
  const valid =
    typeof secret === 'string' &&
    secret.length === expected.length &&
    expected.length > 0 &&
    crypto.timingSafeEqual(Buffer.from(secret), Buffer.from(expected))
  if (!valid) {
    res.status(403).json({ error: 'Forbidden' })
    return false
  }
  return true
}

// Emit a socket event to all clients in a lobby room
app.post('/internal/emit', (req, res) => {
  if (!validateSecret(req, res)) return

  const { lobbyCode, event, data } = req.body as {
    lobbyCode: string
    event: string
    data: unknown
  }

  io.to(`lobby:${lobbyCode}`).emit(event as never, data as never)
  res.json({ ok: true })
})

// Start Twitch chat monitoring for a lobby
app.post('/internal/join-channel', async (req, res) => {
  if (!validateSecret(req, res)) return

  const { channel, lobbyCode, matchId, clip1Id, clip2Id, accessToken, refreshToken } = req.body as {
    channel: string
    lobbyCode: string
    matchId: string
    clip1Id: string
    clip2Id: string
    accessToken: string
    refreshToken: string
  }

  await joinChannel(channel, lobbyCode, matchId, clip1Id, clip2Id, { accessToken, refreshToken })
  res.json({ ok: true })
})

app.post('/internal/leave-channel', async (req, res) => {
  if (!validateSecret(req, res)) return

  const { channel } = req.body as { channel: string }
  await leaveChannel(channel)
  res.json({ ok: true })
})

// ─── Socket.io ───────────────────────────────────────────────────────────────

io.on('connection', (socket) => {
  socket.on('join-lobby', ({ lobbyCode }) => {
    socket.join(`lobby:${lobbyCode}`)
  })

  socket.on('leave-lobby', ({ lobbyCode }) => {
    socket.leave(`lobby:${lobbyCode}`)
  })
})

// ─── Start ───────────────────────────────────────────────────────────────────

const PORT = Number(process.env.PORT ?? 3001)

httpServer.listen(PORT, () => {
  console.log(`[realtime] Server running on port ${PORT}`)
  setupChatBot().catch((err) => {
    console.warn('[twurple] Chat bot not started:', err.message)
  })
})
