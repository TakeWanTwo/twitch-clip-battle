# 🏆 Twitch Clip Battle

Tournament-style Twitch clip voting app. Streamers create lobbies, viewers submit clips and vote in real-time via browser or Twitch chat (`!1` / `!2`).

## Stack

| Layer | Tech |
|---|---|
| Frontend + API | Next.js 14 (App Router) → Vercel |
| Database | PostgreSQL via Supabase + Prisma |
| Auth | NextAuth.js v5 (Twitch OAuth) |
| Real-time | Socket.io → Railway |
| Twitch Chat | Twurple |
| Styling | Tailwind CSS |

## Project Structure

```
apps/
  web/          → Next.js app (Vercel)
  realtime/     → Socket.io + Twurple server (Railway)
packages/
  shared/       → Shared TypeScript types + Socket.io event contracts
```

## Local Development

### Prerequisites
- Node.js 20+
- pnpm (`npm install -g pnpm`)
- A [Supabase](https://supabase.com) project (free tier works)
- A [Twitch Developer App](https://dev.twitch.tv/console/apps)

### Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Web app environment
cp apps/web/.env.example apps/web/.env.local
# → Fill in all values

# 3. Realtime server environment
cp apps/realtime/.env.example apps/realtime/.env
# → Fill in all values

# 4. Run database migrations
cd apps/web && pnpm prisma migrate dev

# 5. Start both servers
pnpm dev
```

The web app runs on http://localhost:3000, the realtime server on http://localhost:3001.

## Environment Variables

### `apps/web/.env.local`

| Variable | Description |
|---|---|
| `DATABASE_URL` | Supabase PostgreSQL connection string |
| `NEXTAUTH_SECRET` | Random secret (`openssl rand -base64 32`) |
| `NEXTAUTH_URL` | App URL (`http://localhost:3000` in dev) |
| `TWITCH_CLIENT_ID` | From dev.twitch.tv |
| `TWITCH_CLIENT_SECRET` | From dev.twitch.tv |
| `TWITCH_APP_ACCESS_TOKEN` | Client credentials token for Twitch API |
| `NEXT_PUBLIC_SOCKET_URL` | Realtime server URL |
| `INTERNAL_SECRET` | Shared secret between web + realtime |
| `REALTIME_SERVER_URL` | Realtime server internal URL |

### `apps/realtime/.env`

| Variable | Description |
|---|---|
| `INTERNAL_SECRET` | Same as web's `INTERNAL_SECRET` |
| `NEXTJS_URL` | Next.js app URL |
| `TWITCH_BOT_USERNAME` | Twitch username for the chat bot |
| `TWITCH_BOT_ACCESS_TOKEN` | Bot's OAuth token (scope: `chat:read chat:edit`) |
| `TWITCH_BOT_REFRESH_TOKEN` | Bot's refresh token |
| `TWITCH_CLIENT_ID` | Same Twitch app Client ID |
| `TWITCH_CLIENT_SECRET` | Same Twitch app Client Secret |
| `CORS_ORIGINS` | Allowed origins (your Vercel URL in prod) |

## Deployment

### Vercel (Web App)

1. Import the repo on [vercel.com](https://vercel.com)
2. Set root directory to `apps/web`
3. Add all env vars from above
4. Deploy

### Railway (Realtime Server)

1. Create new project on [railway.app](https://railway.app)
2. Connect GitHub repo, set root to `apps/realtime`
3. Add all env vars from above
4. Set `PORT=3001`
5. Deploy

After Railway deploy, update `NEXT_PUBLIC_SOCKET_URL` and `REALTIME_SERVER_URL` in Vercel to the Railway service URL.

## How It Works

### Flow

1. **Streamer** logs in with Twitch → creates a lobby (size, clips/user limit, optional category)
2. Lobby gets a **6-char code** (e.g. `XK9T2A`)
3. Streamer shares the join link in chat
4. **Viewers** join without login, enter a display name
5. Viewers submit Twitch clip URLs → auto-fetches title, thumbnail, category
6. Host reviews clips, then **starts the tournament**
7. Bracket is seeded randomly
8. Matches play out one by one: both clips shown side by side
9. Viewers vote by **clicking** or typing **`!1`/`!2` in Twitch chat**
10. Live vote percentage bar updates in real-time via Socket.io
11. Host ends each round → winner advances → final champion declared

### Tournament

- Classic KO bracket (8/16/32 clips)
- All match slots created upfront (future rounds show TBD)
- Winner propagates automatically to next round
- Tie → Clip 1 wins

### Chat Voting

- Twurple connects to the streamer's Twitch channel
- `!1` → vote for left clip, `!2` → vote for right clip
- One vote per Twitch username per match
- Forwards via internal HTTP to Next.js → DB write → Socket.io broadcast
