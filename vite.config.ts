/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { findSecretViteSettings, readSupabaseConfig } from './src/lib/env.ts'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  // Every production build (Cloudflare, GitHub CI, local `npm run build`) gets the Supabase
  // settings from the committed .env.production, or from a build variable or
  // .env.production.local, which win over it. So every build checks them: a missing setting, or
  // a secret key in any VITE_ variable, fails the build instead of shipping a page that shows a
  // setup error, or one that bundles a key that bypasses RLS. Running it in GitHub CI catches a
  // secret before merge. The dev server and tests are not builds and skip it.
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    const secrets = findSecretViteSettings(env)
    if (secrets.length > 0) {
      throw new Error(`Build stopped: ${secrets.join(', ')} holds a secret key. Remove it.`)
    }
    const config = readSupabaseConfig(env)
    if (!config.ok) {
      throw new Error(`Build stopped: ${config.error}`)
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
