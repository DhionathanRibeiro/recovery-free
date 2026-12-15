import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

// A interface é aberta pelo app em Python (pywebview) a partir de arquivos locais, por isso
// caminhos relativos. O modo "demo" gera a versão de demonstração do site (docs/demo), que
// roda no navegador com dados de exemplo, sem tocar em disco nenhum.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  define: { __DEMO__: JSON.stringify(mode === 'demo') },
  build: {
    outDir: fileURLToPath(new URL(mode === 'demo' ? '../docs/demo' : '../src/recoveryfree/gui/web', import.meta.url)),
    emptyOutDir: true,
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
  server: { port: 5173, strictPort: true },
}))
