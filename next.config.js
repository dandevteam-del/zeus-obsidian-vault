/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: new URL('.', import.meta.url).pathname,
  experimental: {
    serverActions: { bodySizeLimit: '20mb' },
  },
}

export default nextConfig
