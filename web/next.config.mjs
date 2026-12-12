import { randomUUID } from 'node:crypto';
import withSerwistInit from '@serwist/next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants.js';

export default function config(phase) {
  const productionBuild = phase === PHASE_PRODUCTION_BUILD;
  if (productionBuild && process.env.VERCEL === '1') {
    const apiUrl = URL.parse(process.env.NEXT_PUBLIC_API_URL ?? '');
    if (apiUrl?.protocol !== 'https:' || apiUrl.username || apiUrl.password || apiUrl.search || apiUrl.hash) {
      throw new Error('Configurá NEXT_PUBLIC_API_URL con la URL pública HTTPS de la API en Vercel.');
    }
  }

  return withSerwistInit({
    swSrc: 'app/sw.ts',
    swDest: 'public/sw.js',
    disable: !productionBuild,
    reloadOnOnline: false,
    additionalPrecacheEntries: ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon-maskable.png', '/apple-touch-icon.png'].map(
      (url) => ({ url, revision: randomUUID() }),
    ),
  })({
    agentRules: false,
    experimental: { agentUpgrade: false },
    async headers() {
      return [{
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      }];
    },
  });
}
