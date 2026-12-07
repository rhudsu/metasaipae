import { defineConfig } from 'vitest/config'

process.env.TZ = 'America/Sao_Paulo'

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.js', 'tests/perf/**/*.test.js'],
    environment: 'happy-dom',
    restoreMocks: true,
  },
})
