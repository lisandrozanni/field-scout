import { randomUUID } from 'node:crypto';
import withSerwistInit from '@serwist/next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants.js';

export default function config(phase) {
  return withSerwistInit({
    swSrc: 'app/sw.ts',
    swDest: 'public/sw.js',
    disable: phase !== PHASE_PRODUCTION_BUILD,
    reloadOnOnline: false,
    additionalPrecacheEntries: ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon-maskable.png', '/apple-touch-icon.png'].map(
      (url) => ({ url, revision: randomUUID() }),
    ),
  })({
    agentRules: false,
    experimental: { agentUpgrade: false },
  });
}
