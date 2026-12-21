import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

function productionCspPlugin(): Plugin {
  let supabaseUrl = '';

  return {
    name: 'reflexion-production-csp',
    apply: 'build',
    configResolved(config) {
      supabaseUrl = typeof config.env?.VITE_SUPABASE_URL === 'string'
        ? config.env.VITE_SUPABASE_URL.trim()
        : '';
    },
    transformIndexHtml() {
      const connectSources = ["'self'", 'https://*.supabase.co', 'wss://*.supabase.co'];
      const originMatch = supabaseUrl.match(/^(https?:\/\/[^/?#]+)/i);
      if (originMatch) {
        const origin = originMatch[1];
        if (!connectSources.includes(origin)) {
          connectSources.push(origin);
        }
        const wsOrigin = origin.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
        if (!connectSources.includes(wsOrigin)) {
          connectSources.push(wsOrigin);
        }
      }

      const csp = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data: blob:",
        "media-src 'self' blob:",
        `connect-src ${connectSources.join(' ')}`,
        "worker-src 'self'",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ');

      return [
        {
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: csp,
          },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    productionCspPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'theme-init.js',
        'icon.svg',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
      ],
      manifest: {
        name: 'Reflexion',
        short_name: 'Reflexion',
        description: 'Nopea treenipäiväkirja ja statistiikat vapaaotteluun ja muuhun urheiluun.',
        theme_color: '#131315',
        background_color: '#131315',
        display: 'standalone',
        orientation: 'any',
        lang: 'fi',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('@supabase')) {
              return 'vendor-supabase';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('react-dom') || id.includes('react/')) {
              return 'vendor-react';
            }
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
