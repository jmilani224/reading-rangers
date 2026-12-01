/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { readSupabaseConfig } from './src/lib/env.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Cloudflare Pages sets CF_PAGES=1 on its builds (production and previews). There, a missing
  // Supabase setting or a secret key in a VITE_ variable fails the build instead of shipping a page
  // that shows a setup error, or one that bundles a key that bypasses RLS. CI and local builds
  // have no settings, so the check runs only on Pages.
  if (process.env.CF_PAGES) {
    const config = readSupabaseConfig(loadEnv(mode, process.cwd(), 'VITE_'))
    if (!config.ok) {
      throw new Error(`Cloudflare Pages build stopped: ${config.error}`)
    }
  }

  return {
    plugins: [react()],
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  }
})
