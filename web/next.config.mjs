/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@puente/shared', '@puente/bindings'],
  env: {
    NEXT_PUBLIC_API_BASE_URL:
      process.env.NEXT_PUBLIC_API_BASE_URL ??
      'https://puente-production-795b5cac.up.railway.app',
  },
};

export default nextConfig;
