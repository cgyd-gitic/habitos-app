import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  resolve: { alias: { '@domain': fileURLToPath(new URL('./supabase/functions/_shared/domain', import.meta.url)) } },
  worker: { format: 'es' },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      // El 3D del maniquí no se descarga al instalar: solo al abrir Cuerpo (se guarda al vuelo en sw.ts).
      injectManifest: { globIgnores: ['**/Viewer3D-*.js', '**/fit.worker-*.js', 'maniqui/**'] },
      injectRegister: 'auto',
      manifest: {
        name: 'Hábitos',
        short_name: 'Hábitos',
        lang: 'es',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        theme_color: '#0f766e',
        background_color: '#f6f7f4',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
