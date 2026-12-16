import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'
const webkit=process.env.FARM_BROWSER==='webkit'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.e2e.ts',
  workers: 1,
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 844, height: 390 },
    browserName:webkit?'webkit':'chromium',
    launchOptions: webkit?{}:{
      executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
      args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false },
})
