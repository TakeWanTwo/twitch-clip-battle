/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@tcb/shared'],
  images: {
    domains: ['static-cdn.jtvnw.net', 'clips-media-assets2.twitch.tv'],
  },
}

module.exports = nextConfig
