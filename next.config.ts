import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // PGlite (Postgres en WASM) solo se usa sin DATABASE_URL: demo local y evaluaciones.
  serverExternalPackages: ['@electric-sql/pglite', '@higgsfield/client'],
  // Las migraciones y la semilla demo se leen en tiempo de ejecución (modo demo): que viajen con las funciones.
  outputFileTracingIncludes: { '/**': ['./db/**/*.sql'] },
  // El portal público es el HTML base de A.R.E.S. (public/portal.html), intacto.
  async rewrites() {
    return { beforeFiles: [{ source: '/', destination: '/portal.html' }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      { source: '/consola/:path*', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] },
    ];
  },
};

export default nextConfig;
