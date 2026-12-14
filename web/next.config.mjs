/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV !== 'production';

const nextConfig = {
  env: {
    NEXT_PUBLIC_API_BASE_URL:
      process.env.NEXT_PUBLIC_API_BASE_URL ??
      'https://puente-production-795b5cac.up.railway.app',
  },
  ...(isDev && {
    async headers() {
      return [
        {
          source: '/_next/static/chunks/:path*',
          headers: [
            { key: 'Cache-Control', value: 'no-cache' },
          ],
        },
      ];
    },
  }),
};

export default nextConfig;
