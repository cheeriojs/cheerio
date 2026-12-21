import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('resolves the browser entry point for React Native', () => {
  // Resolve without loading the package so the test also works before a build.
  const entry = execFileSync(
    process.execPath,
    [
      '--conditions=react-native',
      '--input-type=module',
      '--eval',
      'process.stdout.write(import.meta.resolve("cheerio"))',
    ],
    { encoding: 'utf8' },
  );

  expect(entry).toBe(
    new URL('../../dist/esm/browser/index.js', import.meta.url).href,
  );
});
