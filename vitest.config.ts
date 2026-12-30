import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    // DB 테스트는 같은 데이터를 쓰므로 순서대로 돌린다
    fileParallelism: false,
    testTimeout: 20000,
  },
})
