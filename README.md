# Twitch Clip Battle

Tournament-style Twitch clip voting app. Streamers create lobbies, viewers submit clips and vote in real-time via browser or Twitch chat (`!1` / `!2`).

## Stack

| Layer | Tech |
|---|---|
| Frontend + API | Next.js 14 (App Router) |
| Database | SQLite (dev) / PostgreSQL (prod) + Prisma |
| Auth | NextAuth.js v5 (Twitch OAuth) |
| Real-time | Socket.io |
| Twitch Chat | Twurple (per-streamer, no separate bot account) |
| Styling | Tailwind CSS |

## Project Structure

```
apps/
  web/          → Next.js app (frontend + API routes)
  realtime/     → Socket.io + Twurple server
packages/
  shared/       → Shared TypeScript types + Socket.io event contracts
```

## Local Development

### Prerequisites
- Node.js 20+
- pnpm (`npm install -g pnpm`)
- A [Twitch Developer App](https://dev.twitch.tv/console/apps)

### Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Web app environment
cp apps/web/.env.example apps/web/.env
# → Fill in all values

# 3. Realtime server environment
cp apps/realtime/.env.example apps/realtime/.env
# → Fill in all values

# 4. Run database migrations
cd apps/web && pnpm prisma migrate dev

# 5. Start both servers
cd ../.. && pnpm dev
```

Web app runs on http://localhost:3002, realtime server on http://localhost:3001.

## Environment Variables

### `apps/web/.env`

| Variable | Description |
|---|---|
| `DATABASE_URL` | `file:./dev.db` for SQLite, or PostgreSQL connection string |
| `NEXTAUTH_SECRET` | Random secret — `openssl rand -base64 32` |
| `NEXTAUTH_URL` | App URL (`http://localhost:3002` in dev) |
| `TWITCH_CLIENT_ID` | From dev.twitch.tv |
| `TWITCH_CLIENT_SECRET` | From dev.twitch.tv |
| `NEXT_PUBLIC_SOCKET_URL` | Public URL of the realtime server (`http://localhost:3001` in dev) |
| `REALTIME_SERVER_URL` | Internal URL of the realtime server (`http://localhost:3001` in dev) |
| `INTERNAL_SECRET` | Shared secret between web + realtime — `openssl rand -hex 32` |
| `TOKEN_ENCRYPTION_KEY` | AES-256 key for encrypting stored OAuth tokens — `openssl rand -hex 32` |

### `apps/realtime/.env`

| Variable | Description |
|---|---|
| `PORT` | Port to listen on (default: `3001`) |
| `INTERNAL_SECRET` | Same value as web's `INTERNAL_SECRET` |
| `NEXTJS_URL` | Next.js app URL (`http://localhost:3002` in dev) |
| `CORS_ORIGINS` | Allowed origins, comma-separated (`http://localhost:3002` in dev) |
| `TWITCH_CLIENT_ID` | Same Twitch app Client ID |
| `TWITCH_CLIENT_SECRET` | Same Twitch app Client Secret |

## How It Works

### Flow

1. **Streamer** logs in with Twitch → creates a lobby via a 3-step wizard
2. Configure tournament size (4–128 clips), clips per user, voting duration, optional category filter, allowed channels and date range
3. Lobby gets an **8-char code** (e.g. `XK9T2A3F`) — hidden by default, reveal with a button
4. Streamer shares the join link — viewers join without login, enter a display name
5. Viewers submit Twitch clip URLs → title, thumbnail, category auto-fetched from Twitch API
6. Host reviews clips (approve / reject / delete), can also submit their own clips
7. Host starts the tournament — bracket seeded randomly
8. Matches play one by one: both clips shown side by side as embedded players
9. Viewers vote by **clicking in the browser** or typing **`!1` / `!2` in Twitch chat**
10. Live vote counts update in real-time via Socket.io
11. Host picks the winner (or uses **Coinflip** for a random result with animation)
12. Winner advances — final champion is declared and shown on all screens

### Tournament

- Classic KO bracket (4 / 8 / 16 / 32 / 64 / 128 clips)
- All match slots created upfront
- Winners propagate automatically to the next round
- Coinflip: animated circle flipping between LINKS / RECHTS before settling on the result

### Chat Voting

- No separate bot account needed — Twurple connects to the streamer's own channel using their stored OAuth token
- One vote per Twitch username per match
- Votes forwarded via internal HTTP to Next.js → DB write → Socket.io broadcast to all clients

### Clip Filters

When creating or editing a lobby the host can restrict which clips are accepted:
- **Category** — only clips from a specific Twitch game/category (verified via Twitch API autocomplete)
- **Allowed Channels** — only clips from specific streamers (Twitch channel autocomplete)
- **Date range** — only clips created within a given period

### Profile & History

Streamers have a profile page showing all past lobbies with winner, clip list (including who submitted each clip), and account management.

## Self-Hosting

### VPS (recommended)

See the full guide in the [deployment section](#deployment) below for nginx + PM2 + SSL setup.

### Quick local tunnel (for testing with viewers)

```bash
# Install ngrok once
winget install ngrok   # Windows
brew install ngrok     # macOS

# Tunnel both services
ngrok http 3002   # → share this URL with viewers
ngrok http 3001   # → set as NEXT_PUBLIC_SOCKET_URL
```

Update `NEXTAUTH_URL`, `NEXT_PUBLIC_SOCKET_URL` and the Twitch OAuth redirect URL accordingly.

## Deployment

Both services need to be publicly reachable. Recommended setup:

```
yourdomain.com          → Next.js (port 3002)
realtime.yourdomain.com → Realtime server (port 3001)
```

**1. Switch to PostgreSQL** — change `provider` in `apps/web/prisma/schema.prisma` to `postgresql` and set `DATABASE_URL` accordingly.

**2. Build & run**

```bash
# Web
cd apps/web
pnpm prisma migrate deploy
pnpm build
pnpm start   # or: pm2 start node_modules/.bin/next --name web -- start

# Realtime
cd apps/realtime
pnpm build
node dist/index.js   # or: pm2 start dist/index.js --name realtime
```

**3. nginx** — proxy both domains with WebSocket support (`proxy_set_header Upgrade $http_upgrade`).

**4. SSL** — `certbot --nginx -d yourdomain.com -d realtime.yourdomain.com`

**5. Twitch OAuth redirect** — add `https://yourdomain.com/api/auth/callback/twitch` in the Twitch Developer Console.
