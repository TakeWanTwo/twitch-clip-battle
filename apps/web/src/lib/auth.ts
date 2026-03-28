import NextAuth from 'next-auth'
import type { NextAuthConfig } from 'next-auth'
import Twitch from 'next-auth/providers/twitch'
import { prisma } from './prisma'
import { encryptToken } from './token-crypto'

export const authConfig: NextAuthConfig = {
  providers: [
    Twitch({
      clientId: process.env.TWITCH_CLIENT_ID,
      clientSecret: process.env.TWITCH_CLIENT_SECRET,
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (!account || account.provider !== 'twitch') return false

      const twitchId = account.providerAccountId

      await prisma.user.upsert({
        where: { twitchId },
        update: {
          displayName: user.name!,
          profileImage: user.image,
          accessToken: encryptToken(account.access_token!),
          refreshToken: encryptToken(account.refresh_token ?? ''),
        },
        create: {
          twitchId,
          displayName: user.name!,
          profileImage: user.image,
          accessToken: encryptToken(account.access_token!),
          refreshToken: encryptToken(account.refresh_token ?? ''),
        },
      })

      return true
    },
    async session({ session, token }) {
      if (token.sub) {
        const dbUser = await prisma.user.findUnique({
          where: { twitchId: token.sub },
        })
        if (dbUser) {
          session.user.id = dbUser.id
          session.user.name = dbUser.displayName
          session.user.image = dbUser.profileImage
        }
      }
      return session
    },
    async jwt({ token, account }) {
      if (account) {
        token.accessToken = account.access_token
        token.sub = account.providerAccountId
      }
      return token
    },
  },
  pages: {
    signIn: '/login',
  },
}

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig)
