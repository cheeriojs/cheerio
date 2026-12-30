import { defineConfig, type ViteUserConfig } from 'vitest/config';

const config: ViteUserConfig = defineConfig({
  test: {
    expect: { requireAssertions: true },
    coverage: {
      exclude: [
        'benchmark/**',
        'scripts/**',
        'website/**',
        'dist/**',
        '*.config.ts',
      ],
    },
    typecheck: {
      enabled: true,
      include: ['src/api/extract.spec.ts'],
    },
  },
});

export default config;
