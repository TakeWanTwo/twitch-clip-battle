import NextAuth from 'next-auth'
import type { NextAuthConfig } from 'next-auth'
import { prisma } from './prisma'
import { encryptToken } from './token-crypto'

export const authConfig: NextAuthConfig = {
  providers: [
    {
      id: 'twitch',
      name: 'Twitch',
      type: 'oauth',
      authorization: {
        url: 'https://id.twitch.tv/oauth2/authorize',
        params: {
          scope: 'openid user:read:email',
          claims: JSON.stringify({ id_token: { preferred_username: null, picture: null } }),
        },
      },
      token: 'https://id.twitch.tv/oauth2/token',
      userinfo: 'https://id.twitch.tv/oauth2/userinfo',
      clientId: process.env.TWITCH_CLIENT_ID,
      clientSecret: process.env.TWITCH_CLIENT_SECRET,
      profile(profile) {
        return {
          id: profile.sub,
          name: profile.preferred_username,
          email: profile.email,
          image: profile.picture,
        }
      },
    },
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (!account || account.provider !== 'twitch') return false

      await prisma.user.upsert({
        where: { twitchId: user.id! },
        update: {
          displayName: user.name!,
          profileImage: user.image,
          accessToken: encryptToken(account.access_token!),
          refreshToken: encryptToken(account.refresh_token ?? ''),
        },
        create: {
          twitchId: user.id!,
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
    async jwt({ token, account, user }) {
      if (account) {
        token.accessToken = account.access_token
        token.sub = user.id
      }
      return token
    },
  },
  pages: {
    signIn: '/login',
  },
}

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig)
