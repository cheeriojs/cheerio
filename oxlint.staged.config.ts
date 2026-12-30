import { defineConfig, type OxlintConfig } from 'oxlint';

import config from './oxlint.config.ts';

const stagedConfig: OxlintConfig = defineConfig({
  ...config,
  // Staged files can be edited with only the root package installed.
  options: {
    ...config.options,
    typeAware: false,
    // Type-aware disables would look unused, and `--fix` would delete them.
    reportUnusedDisableDirectives: 'off',
  },
});

export default stagedConfig;
