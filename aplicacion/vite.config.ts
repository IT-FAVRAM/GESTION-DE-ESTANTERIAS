import path from 'path';
import fs from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

const SW_PLACEHOLDERS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_FIREBASE_MEASUREMENT_ID',
] as const;

function injectSwEnv(template: string, env: Record<string, string>): string {
  return SW_PLACEHOLDERS.reduce(
    (src, key) => src.replaceAll(`%%${key}%%`, env[key] || ''),
    template,
  );
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const swTemplatePath = path.resolve(__dirname, 'public/firebase-messaging-sw.js');
  // Id único por build: se compila en la app y se publica en /version.json para
  // que las sesiones abiertas (kioskos) detecten un deploy nuevo y se actualicen.
  const buildId = new Date().toISOString();

  return {
    define: {
      __BUILD_ID__: JSON.stringify(buildId),
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      https: true,
    },
    plugins: [
      react(),
      basicSsl(),
      {
        name: 'inject-firebase-sw-config',
        configureServer(server) {
          server.middlewares.use('/firebase-messaging-sw.js', (_req, res) => {
            const template = fs.readFileSync(swTemplatePath, 'utf-8');
            res.setHeader('Content-Type', 'application/javascript');
            res.setHeader('Service-Worker-Allowed', '/');
            res.end(injectSwEnv(template, env));
          });
        },
        closeBundle() {
          const distDir = path.resolve(__dirname, 'dist');
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(path.join(distDir, 'version.json'), JSON.stringify({ build: buildId }));
          }
          const distSw = path.resolve(__dirname, 'dist/firebase-messaging-sw.js');
          if (fs.existsSync(distSw)) {
            const content = injectSwEnv(fs.readFileSync(distSw, 'utf-8'), env);
            fs.writeFileSync(distSw, content);
          }
        },
      },
    ],
    // En producción se quitan console.log/debug: sacaban sesiones y QR leídos por
    // la consola y cuestan tiempo en las tablets. warn y error se conservan.
    esbuild: mode === 'production' ? { pure: ['console.log', 'console.debug'] } : undefined,
    build: {
      // es2020: las tablets/kioskos son Android modernos y el admin usa navegador
      // actual. Evita transpilar optional-chaining/nullish/async nativos → bundle
      // menor y más rápido. (Si algún dispositivo MUY antiguo fallara, volver a es2015.)
      target: 'es2020',
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        output: {
          // Separa el vendor que CASI NUNCA cambia (firebase, react) en chunks
          // propios y estables: así un cambio de código de la app no invalida la
          // caché del navegador de ~300KB de firebase. Solo se reasignan libs que
          // se cargan SIEMPRE de inicio; las pesadas dinámicas (exceljs, tesseract,
          // html5-qrcode) se dejan a Rollup para preservar su lazy-loading.
          manualChunks(id: string) {
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'vendor-firebase';
            }
            if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//.test(id)) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: ['react', 'react-dom', 'scheduler'],
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'react-router-dom', 'zustand', 'lucide-react'],
      esbuildOptions: {
        define: {
          global: 'globalThis',
        },
      },
    }
  };
});


