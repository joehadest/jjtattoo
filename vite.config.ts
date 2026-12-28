import { cp } from 'node:fs/promises'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, runnerImport } from 'vite'
import { sessions } from './src/data/studio.ts'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'jj-cover',
      transformIndexHtml(html) {
        const id = sessions[0]?.session
        if (!id) return html
        return html.replace('<!-- capa -->', [
          `<link rel="preload" as="image" type="image/avif" media="(width < 900px), (pointer: coarse)" href="/assets/processed/${id}-layer-sm.avif" fetchpriority="high" />`,
          `<link rel="preload" as="image" type="image/webp" media="(min-width: 900px) and (pointer: fine)" href="/assets/processed/${id}-layer.webp" fetchpriority="high" />`,
        ].join('\n    '))
      },
    },
    {
      // Os originais pertencem ao acervo de trabalho. Só publicamos os derivados.
      name: 'jj-public-assets',
      apply: 'build',
      async transformIndexHtml(html) {
        const { module } = await runnerImport<{ markup: string }>('./src/entry-server.tsx', { configFile: false })
        return html.replace('<div id="root"></div>', () => '<div id="root">' + module.markup + '</div>')
      },
      async writeBundle({ dir }) {
        await cp('public/assets', resolve(dir ?? 'dist', 'assets'), { recursive: true })
        await cp('public/robots.txt', resolve(dir ?? 'dist', 'robots.txt'))
        await cp('public/manifest.webmanifest', resolve(dir ?? 'dist', 'manifest.webmanifest'))
        await cp('public/sw.js', resolve(dir ?? 'dist', 'sw.js'))
      },
    },
  ],
  build: {
    copyPublicDir: false,
    target: 'es2022',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three[\\/]build[\\/]three\.core/ },
            { name: 'three-renderer', test: /three[\\/]build[\\/]three\.module/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase/ },
          ],
        },
      },
    },
  },
})
