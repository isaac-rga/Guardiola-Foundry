import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'

import appConfig from './vite.config.ts'

export default defineConfig({
  plugins: appConfig.plugins,
  resolve: appConfig.resolve,
  test: {
    include: ['src/**/*.browser.tsx'],
    testTimeout: 15000,
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
})
