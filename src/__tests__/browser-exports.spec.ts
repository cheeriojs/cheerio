import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

type ExportsValue = string | null | { [condition: string]: ExportsValue };

interface PackageJson {
  browser: string;
  exports: Record<string, ExportsValue>;
  tshy: { exports: Record<string, ExportsValue> };
}

// Read the manifest rather than resolving the package, so this runs before a build.
const pkg = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as PackageJson;

const esmBuild = /^\.\/dist\/esm\//u;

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

// `tshy.exports` is what `npm run build` writes into `exports`, so check both.
describe.each([
  ['exports', pkg.exports],
  ['tshy.exports', pkg.tshy.exports],
])('%s', (_, exportsMap) => {
  it.each(['.', './slim', './utils'])(
    'resolves browser require and import of %s to the ESM build',
    (subpath) => {
      const value = exportsMap[subpath];

      for (const field of ['default', 'types']) {
        const browserImport = resolve(value, ['browser', 'import', field]);
        expect(browserImport).toMatch(esmBuild);
        expect(resolve(value, ['browser', 'require', field])).toBe(
          browserImport,
        );
      }
    },
  );

  it('resolves the browser entry of . to the `browser` field', () => {
    const value = exportsMap['.'];

    expect(resolve(value, ['browser', 'require'])).toBe(pkg.browser);
    expect(resolve(value, ['import'])).not.toBe(pkg.browser);
  });

  it.each(['import', 'require'])(
    'resolves React Native %s of . to the browser build and its types',
    (mode) => {
      const value = exportsMap['.'];

      for (const field of ['default', 'types']) {
        expect(resolve(value, ['react-native', mode, field])).toBe(
          resolve(value, ['browser', mode, field]),
        );
      }
    },
  );
});
