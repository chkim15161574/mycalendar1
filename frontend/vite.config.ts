import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    env: { VITE_API_BASE_URL: 'http://api.test/api' },
    coverage: {
      provider: 'v8',
      include: [
        'src/lib/**',
        'src/stores/**',
        'src/api/**',
        'src/queryClient.ts',
        'src/components/**',
        'src/features/**',
        'src/router.tsx',
      ],
      exclude: ['**/*.test.{ts,tsx}'],
      thresholds: { lines: 90, functions: 90, branches: 90, statements: 90 },
    },
  },
});
