import { defineConfig, type OxfmtConfig } from 'oxfmt';

const config: OxfmtConfig = defineConfig({
  printWidth: 80,
  tabWidth: 2,
  singleQuote: true,
  trailingComma: 'all',
  sortImports: false,
  sortPackageJson: true,
  ignorePatterns: ['benchmark/documents/'],
  astro: true,
  associations: [{ files: ['**/*.svg'], language: 'html' }],
  overrides: [
    {
      files: ['**/*.css', '**/*.yml', '**/*.yaml'],
      options: { singleQuote: false },
    },
  ],
});

export default config;
