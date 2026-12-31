import { defineConfig } from 'vite'

export default defineConfig({
  root: 'web',
  esbuild: { jsx: 'automatic' },
  build: {
    outDir: '../dist/web',
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      onwarn(warning, warn) {
        // A client-only SPA does not use React Server Components directives.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('use client')) return
        warn(warning)
      },
      output: {
        manualChunks: { graph: ['@xyflow/react', '@dagrejs/dagre'] }
      }
    }
  }
})
