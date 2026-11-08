import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 20000,
    // El API se prueba contra la base de pruebas y con un rate limit alto
    // (la prueba del 429 crea su propia app con un límite bajo).
    env: {
      NODE_ENV: 'test',
      DB_NAME: process.env.DB_NAME_TEST ?? 'ShopCart_Test',
      RATE_LIMIT_AUTH_MAX: '1000',
      COOKIE_SECURE: 'true',
      REFRESH_GRACIA_SEGUNDOS: '0',
    },
  },
});
