import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        // Firebase aparte: cambia poco y el navegador lo conserva entre versiones. Messaging sigue diferido.
        codeSplitting: {
          // Firestore va separado del resto: juntos pasan de 500 kB.
          groups: [
            { name: 'webchannel', test: /node_modules[\\/]@firebase[\\/]webchannel-wrapper/ },
            { name: 'firestore', test: /node_modules[\\/]@?firebase[\\/]firestore/, maxSize: 450 * 1024 },
            { name: 'firebase', test: /node_modules[\\/]@?firebase[\\/](?!messaging|firestore|webchannel-wrapper)/ },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',      // el usuario decide cuándo actualizar (ver UpdatePrompt)
      injectRegister: false,      // el registro se hace en main.jsx
      useCredentials: true,       // manifest con cookies: sin ellas Vercel redirige las vistas previas a su login
      includeAssets: ['favicon.svg', 'favicon-16x16.png', 'favicon-32x32.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'REVIX - Inspección de Extintores',
        short_name: 'REVIX',
        description: 'Sistema de inspección y control de extintores para organizaciones y sedes',
        theme_color: '#FFFFFF',
        background_color: '#F3F4F6',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'pwa-192x192.png',      sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png',      sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ]
      },
      workbox: {
        clientsClaim: true,
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],   // incluye /fonts/*.woff2
        // Importar inventario necesita conexión: ni su pantalla ni exceljs (~900 kB) se guardan en los celulares.
        globIgnores: ['**/node_modules/**/*', '**/exceljs*.js', '**/ImportInventory*.js'],
      }
    })
  ],
})
