import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// VITE_ARQUIVO_UNICO=1 gera um único index.html (versão de demonstração, sem servidor).
export default defineConfig(() => ({
  plugins: [react(), ...(process.env.VITE_ARQUIVO_UNICO ? [viteSingleFile()] : [])],
  build: { assetsInlineLimit: process.env.VITE_ARQUIVO_UNICO ? 100_000_000 : 4096, chunkSizeWarningLimit: 4000 },
}))
