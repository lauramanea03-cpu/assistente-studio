import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// VITE_BASE: '/' per Netlify/Vercel/Cloudflare, '/nome-repo/' per GitHub Pages
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-180.png', 'icon.svg'],
      manifest: {
        name: 'Primo passo',
        short_name: 'Primo passo',
        description: 'Assistente di studio: una cosa alla volta.',
        lang: 'it',
        display: 'standalone',
        orientation: 'any',
        background_color: '#ffffff',
        theme_color: '#2563c9',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mjs}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
})
