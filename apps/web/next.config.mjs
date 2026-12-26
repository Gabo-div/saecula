import { fileURLToPath } from 'node:url'

/** @type {import('next').NextConfig} */
const backend = process.env.BACKEND_URL || 'http://localhost:8080'

const nextConfig = {
  reactStrictMode: true,
  // A server with only what it uses, for the image of deploy/web.Dockerfile.
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
  // Workspace packages that ship TypeScript source.
  transpilePackages: ['@saecula/contracts', '@saecula/shared'],
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${backend}/api/:path*` },
      { source: '/auth/:path*', destination: `${backend}/auth/:path*` },
    ]
  },
}

export default nextConfig
