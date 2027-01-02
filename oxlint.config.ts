import { readFileSync } from 'node:fs';

import { defineConfig, type OxlintConfig } from 'oxlint';

/**
 * Rules turned off (each group says why they do not fit this code).
 *
 * @param rules - The names of the rules.
 * @returns The rules, each turned off.
 */
function off(...rules: string[]): Record<string, 'off'> {
  return Object.fromEntries(rules.map((rule) => [rule, 'off']));
}

const { dependencies } = JSON.parse(
  readFileSync(new URL('package.json', import.meta.url), 'utf8'),
) as { dependencies: Record<string, string> };
const runtimePackages = Object.keys(dependencies);

const config: OxlintConfig = defineConfig({
  plugins: [
    'eslint',
    'typescript',
    'unicorn',
    'oxc',
    'import',
    'jsdoc',
    'node',
    'promise',
    'vitest',
  ],
  // Enable these categories broadly and opt in to restriction rules individually.
  categories: {
    correctness: 'error',
    suspicious: 'error',
    pedantic: 'error',
    perf: 'error',
    style: 'error',
  },
  options: { typeAware: true, reportUnusedDisableDirectives: 'error' },
  env: { node: true },
  rules: {
    eqeqeq: ['error', 'smart'],
    'one-var': ['error', 'never'],
    'func-style': ['error', 'declaration', { allowTypeAnnotation: true }],
    // In a module, a function declared in a block is scoped to that block.
    'no-inner-declarations': [
      'error',
      'functions',
      { blockScopedFunctions: 'allow' },
    ],
    'prefer-arrow-callback': ['error', { allowNamedFunctions: true }],
    'prefer-destructuring': ['error', { object: true, array: false }],
    'capitalized-comments': [
      'error',
      'always',
      // (Lines continuing a comment continue its sentence.)
      { ignorePattern: 'oxfmt-ignore', ignoreConsecutiveComments: true },
    ],
    yoda: ['error', 'never'],
    curly: ['error', 'multi-line'],
    'no-unused-vars': [
      'error',
      { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
    ],
    'unicorn/catch-error-name': ['error', { name: 'error' }],
    // Tests pass `undefined` on purpose, and stubs return it.
    'unicorn/no-useless-undefined': [
      'error',
      { checkArguments: false, checkArrowFunctionBody: false },
    ],
    // Reading files once while a module loads is fine.
    'node/no-sync': ['error', { allowAtRootLevel: true }],
    'import/consistent-type-specifier-style': [
      'error',
      'prefer-top-level-if-only-type-imports',
    ],
    'unicorn/numeric-separators-style': [
      'error',
      { hexadecimal: { onlyIfContainsSeparator: true } },
    ],
    'typescript/explicit-member-accessibility': [
      'error',
      { accessibility: 'no-public' },
    ],
    'typescript/no-confusing-void-expression': [
      'error',
      { ignoreArrowShorthand: true },
    ],
    'typescript/switch-exhaustiveness-check': [
      'error',
      { considerDefaultExhaustiveForUnions: true },
    ],
    'vitest/consistent-test-filename': [
      'error',
      { pattern: String.raw`.*\.spec\.[cm]?[jt]sx?$` },
    ],
    'jsdoc/check-tag-names': [
      'error',
      { definedTags: ['category', 'private'] },
    ],

    // Opt in to individual restriction rules.
    // Methods that implement an abstract one can't be static.
    'class-methods-use-this': ['error', { ignoreOverrideMethods: true }],
    'no-alert': 'error',
    'no-bitwise': 'error',
    'no-console': 'error',
    'no-div-regex': 'error',
    'no-empty': 'error',
    'no-empty-function': 'error',
    'no-implicit-globals': 'error',
    'no-proto': 'error',
    'no-regex-spaces': 'error',
    'no-restricted-globals': 'error',
    'no-restricted-properties': 'error',
    'no-sequences': 'error',
    'no-var': 'error',
    'no-void': 'error',
    'unicode-bom': 'error',
    'import/extensions': 'error',
    'import/no-amd': 'error',
    'import/no-commonjs': 'error',
    'import/no-cycle': 'error',
    'import/no-dynamic-require': 'error',
    'import/no-webpack-loader-syntax': 'error',
    'import/unambiguous': 'error',
    'jsdoc/check-access': 'error',
    'jsdoc/empty-tags': 'error',
    'node/handle-callback-err': 'error',
    'node/no-new-require': 'error',
    'node/no-path-concat': 'error',
    'node/no-process-env': 'error',
    'oxc/bad-bitwise-operator': 'error',
    'oxc/no-const-enum': 'error',
    'promise/catch-or-return': 'error',
    'promise/spec-only': 'error',
    'typescript/no-empty-object-type': 'error',
    'typescript/no-explicit-any': 'error',
    'typescript/no-import-type-side-effects': 'error',
    'typescript/no-namespace': 'error',
    'typescript/no-require-imports': 'error',
    'typescript/no-restricted-types': 'error',
    'typescript/no-var-requires': 'error',
    'typescript/non-nullable-type-assertion-style': 'error',
    'typescript/prefer-literal-enum-member': 'error',
    'typescript/use-unknown-in-catch-callback-variable': 'error',
    'unicorn/import-style': 'error',
    'unicorn/no-abusive-eslint-disable': 'error',
    'unicorn/no-anonymous-default-export': 'error',
    'unicorn/no-array-for-each': 'error',
    'unicorn/no-document-cookie': 'error',
    'unicorn/no-length-as-slice-end': 'error',
    'unicorn/no-magic-array-flat-depth': 'error',
    'unicorn/no-process-exit': 'error',
    'unicorn/prefer-modern-math-apis': 'error',
    'unicorn/prefer-module': 'error',
    'unicorn/prefer-node-protocol': 'error',
    'unicorn/prefer-number-properties': 'error',
    // Nursery rules, which this code passes. Their checks may still change.
    'no-unreachable-loop': 'error',
    'no-useless-assignment': 'error',
    'import/export': 'error',
    'import/named': 'error',
    'promise/no-return-in-finally': 'error',
    'typescript/prefer-optional-chain': 'error',

    ...off(
      // Tests compare with literal counts and positions.
      'no-magic-numbers',
      // DOM code names nodes and indices `$`, `i` and `el`.
      'id-length',
    ),
    // Domhandler's nodes use null for absent parents and siblings.
    ...off('unicorn/no-null'),
    ...off(
      // An early `continue` keeps loop bodies flat.
      'no-continue',
      // Contradicts unicorn/prefer-ternary.
      'no-ternary',
      // Conditional chains, as in load.ts, read as a table of cases.
      'no-nested-ternary',
      // Oxfmt removes the parentheses this rule asks for.
      'unicorn/no-nested-ternary',
      // Undici's stream and Node's HTTP server only take callbacks.
      'promise/avoid-new',
    ),
    // On for published files below. Tests, scripts and the website's build run in Node.
    ...off('import/no-nodejs-modules'),
    'typescript/require-await': 'error',
    // Oxfmt sorts the import declarations; this sorts the names inside each.
    'sort-imports': [
      'error',
      { ignoreDeclarationSort: true, ignoreCase: true },
    ],
    // The deepest nesting and the longest parameter list in this code.
    'max-depth': ['error', 5],
    'max-params': ['error', 6],
    // A function that needs more says why in a comment.
    'max-statements': ['error', 26],
    'max-lines-per-function': [
      'error',
      { max: 75, skipBlankLines: true, skipComments: true },
    ],
    // Files over 500 lines need a strong reason, so the larger files are listed below.
    'max-lines': [
      'error',
      { max: 500, skipBlankLines: true, skipComments: true },
    ],
    ...off(
      // The TODO(next major) notes record planned breaking changes.
      'no-warning-comments',
      // Comments label the branches of conditional chains, as in load.ts.
      'no-inline-comments',
      // `let x = undefined` would contradict unicorn/no-useless-undefined.
      'init-declarations',
      // An autofix would reorder about 160 objects, many of them in tests and the website.
      'sort-keys',
    ),
    ...off(
      // The public API is named exports, declared where they are defined. Astro pages need named exports.
      'import/no-named-export',
      'import/prefer-default-export',
      'import/group-exports',
      // Would move about 100 exported declarations below their helpers.
      'import/exports-last',
      // Cheerio's class gets each API module's functions through a namespace import.
      'import/no-namespace',
    ),
    // Oxfmt writes hex digits in lowercase.
    ...off('unicorn/number-literal-case'),
    ...off(
      // TypeScript has the types, and JSDoc copies of them would go stale.
      'jsdoc/require-param-type',
      'jsdoc/require-returns-type',
      'jsdoc/require-yields-type',
      // Would change the published types.
      'typescript/prefer-readonly-parameter-types',
      // Nodes are narrowed by assertion after their type is checked.
      'typescript/no-unsafe-type-assertion',
    ),
    ...off(
      // Vitest's `expect.requireAssertions` fails every test that asserts nothing.
      'vitest/prefer-expect-assertions',
      // Table tests branch on their case.
      'vitest/no-conditional-in-test',
      // Contradicts vitest/prefer-importing-vitest-globals.
      'vitest/no-importing-vitest-globals',
      // On for test files below. Outside them it reads top-level code as test setup.
      'vitest/require-hook',
      // A test checks the cases of one call; 201 tests have more than five.
      'vitest/max-expects',
      // Reports `cheerio`, which names a fixture or the module here, not a function.
      'vitest/prefer-describe-function-title',
      // Contradict vitest/prefer-strict-boolean-matchers.
      'vitest/prefer-to-be-truthy',
      'vitest/prefer-to-be-falsy',
      // Attribute maps have no prototype, so toStrictEqual fails against object literals.
      'vitest/prefer-strict-equal',
      // Blank lines around every group of expects: about 700 lines in tests.
      'vitest/padding-around-all',
      'vitest/padding-around-expect-groups',
      // Contradicts vitest/require-hook.
      'vitest/no-hooks',
    ),
    // `_root`, `_make` and other underscored members are API that plugins use.
    ...off('no-underscore-dangle'),
    // On for published files below. Tests exercise the deprecated API on purpose.
    ...off('typescript/no-deprecated'),
    // TypeScript's noImplicitReturns finds a missing return already; these would turn `return;` into `return undefined;`.
    ...off('typescript/consistent-return', 'no-useless-return'),
    // Method shorthand is the shorter way to write a function member.
    ...off('typescript/method-signature-style'),
    // Arrow functions without braces also return a value where the caller ignores it.
    ...off('typescript/strict-void-return'),
    // Fast paths compare one UTF-16 code unit with ASCII characters.
    ...off('unicorn/prefer-code-point'),
    // With a global regular expression, replaceAll does the same as replace, but makes `.data(name)` slower.
    ...off('unicorn/prefer-string-replace-all'),
    // Truthiness checks also guard against JavaScript callers' values.
    ...off('typescript/strict-boolean-expressions'),
    ...off(
      // Five of its six loops run over Cheerio objects or plain array-likes. Plain ones have no iterator, and `for…of` over a Cheerio object is many times slower.
      'typescript/prefer-for-of',
      // Mostly Cheerio's `.find(selector)`, taken for Array#find; the rest pass type guards like isTag.
      'unicorn/no-array-callback-reference',
    ),
    // Chained assignments link sibling nodes, and `const data = (el.data ??= {})` reads the property once.
    ...off('no-multi-assign'),
    // Replacements use group numbers: `$1` in the blog excerpt, the callback's arguments in camelCase.
    ...off('prefer-named-capture-group'),
    // Nested scopes reuse names like `$` and `$fruits`.
    ...off('no-shadow'),
    // Some function expressions have a name, which stack traces show; callbacks that use `this` have none.
    ...off('func-names'),
    // The streaming API takes Node-style callbacks.
    ...off('promise/prefer-await-to-callbacks'),
  },
  overrides: [
    {
      files: ['**/*.{cjs,js,jsx,mjs}'],
      rules: { 'no-undef': 'error' },
    },
    {
      files: ['src/**'],
      // Match the files omitted by npm and tshy.
      excludeFiles: [
        '**/*.spec.{js,ts}',
        '**/__fixtures__/*',
        '**/__tests__/*',
      ],
      // Published files can only use dependencies installed for consumers.
      rules: {
        // Browsers load these files too; only the Node entry point below may use Node's modules.
        'import/no-nodejs-modules': 'error',
        'typescript/no-deprecated': 'error',
        'no-restricted-imports': [
          'error',
          {
            paths: [
              {
                name: 'undici',
                allowTypeImports: true,
                message:
                  'Bun has a built-in module of this name. Import `undici/index.js`.',
              },
            ],
            patterns: [
              {
                regex: String.raw`^\.\.?/(?:(?:.*/)?(?:__fixtures__|__tests__)(?:/|$)|.*\.spec\.[cm]?[jt]sx?$)`,
                message:
                  'Published files cannot import test fixtures or tests.',
              },
              {
                // Source files in this layout need at most one direct parent hop.
                regex: String.raw`^\.\.?/(?:.*/)?\.\.(?:/|$)`,
                message: 'Use direct paths within src for published imports.',
              },
              {
                group: [
                  '**',
                  ...runtimePackages.map((name) => `!${name}`),
                  '!node:*',
                  // Recheck paths so a package name only matches at the start.
                  '*/**',
                  '!./**',
                  '!../**',
                  '!node:*/**',
                  ...runtimePackages
                    .filter((name) => name.startsWith('@'))
                    .map((name) => `!${name}`),
                  ...runtimePackages.map((name) => `!${name}/**`),
                ],
                message:
                  'Declare runtime imports in package.json dependencies.',
              },
            ],
          },
        ],
        // The public API is named exports.
        'import/no-default-export': 'error',
        // Node.js can't `require()` a module that waits at the top level.
        'node/no-top-level-await': 'error',
        // JavaScript callers pass values that the types rule out, so conversions that look unnecessary aren't.
        ...off(
          'no-implicit-coercion',
          'typescript/no-unnecessary-template-expression',
          'typescript/no-unnecessary-type-conversion',
        ),
      },
    },
    {
      files: ['src/index.ts'],
      // The entry point for Node, with streams and fetching.
      rules: off('import/no-nodejs-modules'),
    },
    {
      files: ['src/*.{js,jsx,ts,tsx,mjs,mts,cjs,cts}'],
      excludeFiles: ['**/*.spec.{js,ts}'],
      // A parent import from a top-level source file would leave src.
      rules: { 'import/no-relative-parent-imports': 'error' },
    },
    {
      files: ['src/api/**', 'src/static.ts'],
      // The class in cheerio.ts installs instance methods.
      // The loader in load.ts installs helpers on the querying function.
      rules: off('oxc/no-this-in-exported-function'),
    },
    {
      files: ['src/api/traversing.ts', 'src/api/traversing.spec.ts'],
      // Cheerio-select 2 types nodes with domhandler 5's classes and enum. They match ours structurally.
      rules: off(
        'typescript/no-unsafe-class-instance-assignment',
        'typescript/no-unsafe-enum-assignment',
      ),
    },
    {
      files: [
        'src/api/attributes.ts',
        'src/api/manipulation.ts',
        'src/api/traversing.ts',
      ],
      // Each file holds one category of the API, whose methods share helpers.
      rules: off('max-lines'),
    },
    {
      files: ['website/astro.config.ts'],
      // Astro's configuration imports each integration and plugin.
      rules: off('import/max-dependencies'),
    },
    {
      files: ['website/src/env.d.ts'],
      // Astro needs an ambient script. Oxlint reports this rule at byte zero, outside the inline disable's range.
      rules: off('import/unambiguous'),
    },
    {
      files: ['**/*.spec.ts'],
      env: { vitest: true },
      rules: {
        // A describe callback holds a whole suite.
        ...off('max-statements', 'max-lines-per-function', 'max-lines'),
        // Assertions look at a method without calling it.
        ...off('typescript/unbound-method'),
        'vitest/require-hook': 'error',
        'vitest/expect-expect': [
          'error',
          { assertFunctionNames: ['expect', 'testAppleSelect'] },
        ],
      },
    },
    {
      files: ['benchmark/**', 'scripts/**', 'website/scripts/**'],
      rules: off('no-console', 'node/no-process-env'),
    },
    {
      files: ['website/src/**'],
      env: { browser: true },
      rules: off(
        // The scripts' flags on window would need `declare var`, which no-var rejects.
        'unicorn/prefer-global-this',
        // The scripts use members of HTMLElement, and querySelector returns Element.
        'unicorn/prefer-query-selector',
        // Scripts run again after each page swap, and `.onclick` replaces the previous handler.
        'unicorn/prefer-add-event-listener',
        // The fix would mutate the content entries that are being mapped.
        'oxc/no-map-spread',
      ),
    },
    {
      files: ['**/*.astro'],
      rules: {
        // Components are named in PascalCase, pages after their URLs.
        'unicorn/filename-case': [
          'error',
          { cases: { kebabCase: true, pascalCase: true } },
        ],
        // Stylesheets are imported for their side effects.
        'import/no-unassigned-import': [
          'error',
          { allow: ['**/*.css', '@docsearch/css'] },
        ],
        ...off(
          // Astro bundles these scripts as modules; Oxlint reads them as classic scripts.
          'import/unambiguous',
          'no-implicit-globals',
          // Google's gtag snippet stays as Google ships it: gtag.js reads `arguments`.
          'logical-assignment-operators',
          'prefer-rest-params',
          // For an object type over several lines, `Array<{` says at the start that it is a list.
          'typescript/array-type',
          // Comments at the end of a line show what a replacement does, such as `**bold** → bold`.
          'capitalized-comments',
        ),
      },
    },
  ],
});

export default config;
