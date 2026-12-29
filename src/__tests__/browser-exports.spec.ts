import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

type ExportsValue = string | null | { [condition: string]: ExportsValue };

interface PackageJson {
  main: string;
  exports: Record<string, ExportsValue>;
}

// Read the manifest rather than resolving the package, so this runs before a build.
const pkg = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as PackageJson;

/**
 * Resolves an `exports` value the way Node and bundlers do: the first key
 * that is `default` or one of the active conditions wins.
 *
 * @param value - The `exports` value of one subpath.
 * @param conditions - The active conditions.
 * @returns The target, or `undefined` if no condition matches.
 */
function resolve(
  value: ExportsValue,
  conditions: string[],
): string | null | undefined {
  if (typeof value === 'string' || value === null) return value;
  for (const [condition, target] of Object.entries(value)) {
    if (condition !== 'default' && !conditions.includes(condition)) continue;
    const resolved = resolve(target, conditions);
    if (resolved !== undefined) return resolved;
  }
  return undefined;
}

describe.each(['import', 'require'])('%s of the main entry', (mode) => {
  const value = pkg.exports['.'];

  it.each(['browser', 'react-native'])(
    'resolves to the browser entry and its types with the %s condition',
    (platform) => {
      expect(resolve(value, [platform, mode])).toBe('./dist/index-browser.mjs');
      expect(resolve(value, [platform, mode, 'types'])).toBe(
        './dist/index-browser.d.mts',
      );
    },
  );

  it('resolves to the `main` field in Node', () => {
    expect(resolve(value, ['node', mode])).toBe(pkg.main);
  });
});
