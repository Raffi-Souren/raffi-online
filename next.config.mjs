/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    outputFileTracingIncludes: {
      '/api/raf-os': ['./lib/raf-os-pdf-worker.cjs', './node_modules/pdf-lib/dist/pdf-lib.min.js'],
    },
  },
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  async redirects() {
    return [
      {
        source: '/lab/research-architecture',
        destination: '/lab/architecture-studio',
        permanent: true,
      },
      // /lab and /world have no page of their own. Without these, /lab was a 404
      // and /world served the game's HTML at the wrong base, so it lost its styles.
      {
        source: '/lab',
        destination: '/lab/tape-shelf',
        permanent: false,
      },
      {
        source: '/world',
        destination: '/?app=world',
        permanent: false,
      },
      // Short links for the apps people share.
      {
        source: '/raf-os',
        destination: '/?app=startup',
        permanent: false,
      },
      {
        source: '/news',
        destination: '/?app=news',
        permanent: false,
      },
    ]
  },
  async rewrites() {
    return [
      // Talks are self-contained decks in public/talks/<slug>/index.html.
      // These map the clean URLs onto those files.
      { source: '/talks', destination: '/talks/index.html' },
      { source: '/talks/:slug([a-z0-9-]+)', destination: '/talks/:slug/index.html' },
    ]
  },
  async headers() {
    return [
      {
        // Single source of truth for security headers (deduped from vercel.json).
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            // SAMEORIGIN keeps RAFFI WORLD (a same-origin iframe) working while
            // blocking off-origin framing/clickjacking.
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'self'; frame-src 'self' https://raffi-souren.github.io https://w.soundcloud.com https://api.soundcloud.com https://soundcloud.com https://player.vimeo.com https://vimeo.com https://www.youtube.com https://youtube.com https://www.youtube-nocookie.com; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://w.soundcloud.com https://connect.soundcloud.com https://player.vimeo.com https://www.youtube.com https://va.vercel-scripts.com; object-src 'none'; base-uri 'self'; form-action 'self';",
          },
          {
            // Browser features the site never uses stay off, for the page and
            // anything it embeds. Gamepad, fullscreen, autoplay, motion and
            // clipboard are left alone: the World, the emulator and the
            // players need them.
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), midi=(), browsing-topics=()',
          },
          {
            // HTTPS only, here and on every subdomain, for two years.
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains',
          },
        ],
      },
      {
        // EmulatorJS needs its CDN and generated core scripts only inside its
        // dedicated iframe; the portfolio keeps its existing script policy.
        source: '/emulator/:path*',
        headers: [{
          key: 'Content-Security-Policy',
          value: "default-src 'self' blob: data: https://cdn.emulatorjs.org; script-src 'self' blob: 'unsafe-eval' https://cdn.emulatorjs.org; style-src 'self' 'unsafe-inline' https://cdn.emulatorjs.org; worker-src 'self' blob:; frame-ancestors 'self'; object-src 'none'; base-uri 'none';",
        }],
      },
    ]
  },
}

export default nextConfig
