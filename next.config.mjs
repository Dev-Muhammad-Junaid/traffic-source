/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_BUILD_DIR || '.next',
  reactStrictMode: true,
  serverExternalPackages: ['better-sqlite3', 'ua-parser-js'],
  async rewrites() {
    // Booking short links: /go/<slug> records the click, then redirects to Cal.com.
    return [{ source: '/go/:slug', destination: '/api/go/:slug' }];
  },
  async headers() {
    return [
      {
        // The dashboard is private: keep every page out of search indexes.
        // (Not blocked in robots.txt, so crawlers can still see this header and drop indexed URLs.)
        source: '/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/api/collect',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'POST, OPTIONS' },
          { key: 'Access-Control-Allow-Headers', value: 'Content-Type' },
        ],
      },
      {
        source: '/t.js',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        ],
      },
    ];
  },
};

export default nextConfig;

import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());
