/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { findSecretViteSettings, readSupabaseConfig } from './src/lib/env.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Cloudflare's build systems mark their builds: Workers Builds (what reading-rangers.app uses)
  // sets WORKERS_CI=1, and Pages sets CF_PAGES=1. There, a missing Supabase setting, or a secret
  // key in any VITE_ variable, fails the build instead of shipping a page that shows a setup error,
  // or one that bundles a key that bypasses RLS. GitHub CI and local builds have no settings, so
  // the check runs only on Cloudflare.
  if (process.env.WORKERS_CI || process.env.CF_PAGES) {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    const secrets = findSecretViteSettings(env)
    if (secrets.length > 0) {
      throw new Error(`Cloudflare Pages build stopped: ${secrets.join(', ')} holds a secret key. Remove it.`)
    }
    const config = readSupabaseConfig(env)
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
