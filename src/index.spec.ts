import { createServer, type RequestListener, type Server } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { Writable } from 'node:stream';

import type * as undici from 'undici';
import {
  Agent,
  BalancedPool,
  Client,
  type Dispatcher,
  getGlobalDispatcher,
  H2CClient,
  interceptors,
  MockAgent,
  Pool,
  ProxyAgent,
  RetryAgent,
  RoundRobinPool,
  setGlobalDispatcher,
} from 'undici';
import { afterEach, describe, expect, it, vi } from 'vitest';

import * as cheerio from './index.js';

function loadFreshUndici(): typeof undici {
  const req = createRequire(import.meta.url);
  const undiciDir = `${path.dirname(req.resolve('undici'))}${path.sep}`;
  for (const key of Object.keys(req.cache)) {
    if (key.startsWith(undiciDir)) {
      delete req.cache[key];
    }
  }
  return req('undici') as typeof undici;
}

function noop() {
  // Ignore
}

// Returns a promise and a resolve function
function getPromise() {
  let cb!: (error: Error | null | undefined, $: cheerio.CheerioAPI) => void;
  const promise = new Promise<cheerio.CheerioAPI>((resolve, reject) => {
    cb = (error, $) => (error ? reject(error) : resolve($));
  });

  return { promise, cb };
}

const TEST_HTML = '<h1>Hello World</h1><a href="link">Example</a>';
const TEST_HTML_UTF16 = Buffer.from(TEST_HTML, 'utf16le');
const TEST_HTML_UTF16_BOM = Buffer.from([
  // UTF16-LE BOM
  0xff,
  0xfe,
  ...TEST_HTML_UTF16,
]);

describe('loadBuffer', () => {
  it('should parse UTF-8 HTML', () => {
    const $ = cheerio.loadBuffer(Buffer.from(TEST_HTML));

    expect($.html()).toBe(
      `<html><head></head><body>${TEST_HTML}</body></html>`,
    );
  });

  it('should parse UTF-16 HTML', () => {
    const $ = cheerio.loadBuffer(TEST_HTML_UTF16_BOM);

    expect($.html()).toBe(
      `<html><head></head><body>${TEST_HTML}</body></html>`,
    );
  });
});

describe('stringStream', () => {
  it('should use parse5 by default', async () => {
    const { promise, cb } = getPromise();
    const stream = cheerio.stringStream({}, cb);

    expect(stream).toBeInstanceOf(Writable);

    stream.end(TEST_HTML);

    const $ = await promise;

    expect($.html()).toBe(
      `<html><head></head><body>${TEST_HTML}</body></html>`,
    );
  });

  it('should error from parse5 on buffer', () => {
    const stream = cheerio.stringStream({}, noop);
    expect(stream).toBeInstanceOf(Writable);

    expect(() => stream.write(Buffer.from(TEST_HTML))).toThrow(
      'Parser can work only with string streams.',
    );
  });

  it('should use htmlparser2 for XML', async () => {
    const { promise, cb } = getPromise();
    const stream = cheerio.stringStream({ xmlMode: true }, cb);

    expect(stream).toBeInstanceOf(Writable);

    stream.end(TEST_HTML);

    const $ = await promise;

    expect($.html()).toBe(TEST_HTML);
  });
});

describe('decodeStream', () => {
  it('should use parse5 by default', async () => {
    const { promise, cb } = getPromise();
    const stream = cheerio.decodeStream({}, cb);

    expect(stream).toBeInstanceOf(Writable);

    stream.end(TEST_HTML_UTF16_BOM);

    const $ = await promise;

    expect($.html()).toBe(
      `<html><head></head><body>${TEST_HTML}</body></html>`,
    );
    expect($('a').prop('href')).toBe('link');
  });

  it('should use htmlparser2 for XML', async () => {
    const { promise, cb } = getPromise();
    const stream = cheerio.decodeStream({ xmlMode: true }, cb);

    expect(stream).toBeInstanceOf(Writable);

    stream.end(TEST_HTML_UTF16_BOM);

    const $ = await promise;

    expect($.html()).toBe(TEST_HTML);
  });
});

describe('fromURL', () => {
  const servers: Server[] = [];

  function createTestServer(
    contentType: string,
    body: string | Buffer,
    handler: RequestListener = (_req, res) => {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(body);
    },
  ): Promise<number> {
    return new Promise((resolve, reject) => {
      const server = createServer(handler);
      servers.push(server);

      server.listen(0, () => {
        const address = server.address();

        if (typeof address === 'string' || address == null) {
          reject(new Error('Failed to get port'));
        } else {
          resolve(address.port);
        }
      });
    });
  }

  afterEach(async () => {
    const openServers = [...servers];
    servers.length = 0;
    await Promise.all(
      openServers.map(
        (server) =>
          new Promise<void>((resolve, reject) => {
            server.close((err) => (err ? reject(err) : resolve()));
          }),
      ),
    );
  });

  it('should fetch UTF-8 HTML', async () => {
    const port = await createTestServer('text/html', TEST_HTML);
    const $ = await cheerio.fromURL(`http://localhost:${port}`);

    expect($.html()).toBe(
      `<html><head></head><body>${TEST_HTML}</body></html>`,
    );
  });

  it('should fetch UTF-16 HTML', async () => {
    const port = await createTestServer(
      'text/html; charset=utf-16le',
      TEST_HTML_UTF16,
    );
    const $ = await cheerio.fromURL(`http://localhost:${port}`);

    expect($.html()).toBe(
      `<html><head></head><body>${TEST_HTML}</body></html>`,
    );
  });

  it('should parse XML based on Content-Type', async () => {
    const port = await createTestServer('text/xml', TEST_HTML);
    const $ = await cheerio.fromURL(`http://localhost:${port}`);

    expect($.html()).toBe(TEST_HTML);
  });

  it('should throw on non-HTML/XML Content-Type', async () => {
    const port = await createTestServer('text/plain', TEST_HTML);
    await expect(cheerio.fromURL(`http://localhost:${port}`)).rejects.toThrow(
      'The content-type "text/plain" is neither HTML nor XML.',
    );
  });

  it('should throw on non-2xx responses', async () => {
    const port = await createTestServer('text/html', TEST_HTML, (_, res) => {
      res.writeHead(500);
      res.end();
    });

    await expect(cheerio.fromURL(`http://localhost:${port}`)).rejects.toThrow(
      'Response Error',
    );
  });

  it('should follow redirects', async () => {
    let firstRequestUrl: string | undefined;
    let secondRequestUrl: string | undefined;
    const port = await createTestServer('text/html', TEST_HTML, (req, res) => {
      if (firstRequestUrl === undefined) {
        firstRequestUrl = req.url;
        res.writeHead(302, { Location: `http://localhost:${port}/final/path` });
        res.end();
      } else {
        secondRequestUrl = req.url;
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(TEST_HTML);
      }
    });

    const $ = await cheerio.fromURL(`http://localhost:${port}/first`);
    expect(firstRequestUrl).toBe('/first');
    expect(secondRequestUrl).toBe('/final/path');
    expect($.html()).toBe(
      `<html><head></head><body>${TEST_HTML}</body></html>`,
    );
    expect($('a').prop('href')).toBe(`http://localhost:${port}/final/link`);
  });

  it('should follow cross-origin redirects', async () => {
    let targetRequestUrl: string | undefined;
    const targetPort = await createTestServer(
      'text/html',
      TEST_HTML,
      (req, res) => {
        targetRequestUrl = req.url;
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(TEST_HTML);
      },
    );
    const originPort = await createTestServer('text/html', '', (_req, res) => {
      res.writeHead(302, {
        Location: `http://localhost:${targetPort}/final/path`,
      });
      res.end();
    });

    const $ = await cheerio.fromURL(`http://localhost:${originPort}/start`);

    expect(targetRequestUrl).toBe('/final/path');
    expect($.html()).toBe(
      `<html><head></head><body>${TEST_HTML}</body></html>`,
    );
    expect($('a').prop('href')).toBe(
      `http://localhost:${targetPort}/final/link`,
    );
  });

  it('should not fetch from the original origin after a cross-origin redirect', async () => {
    const targetPort = await createTestServer(
      'text/html',
      '<p>target origin</p><a href="page">target</a>',
    );
    const originPort = await createTestServer('text/html', '', (req, res) => {
      if (req.url === '/start') {
        res.writeHead(302, {
          Location: `http://localhost:${targetPort}/final/path`,
        });
        res.end();
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<p>original origin</p>');
      }
    });

    const $ = await cheerio.fromURL(`http://localhost:${originPort}/start`);

    expect($('p').text()).toBe('target origin');
    expect($('a').prop('href')).toBe(
      `http://localhost:${targetPort}/final/page`,
    );
  });

  it('should set `baseURI` to the requested URL when there is no redirect', async () => {
    const port = await createTestServer(
      'text/html',
      '<a id="relative" href="link">relative</a><a id="rooted" href="/link">rooted</a>',
    );

    const $ = await cheerio.fromURL(`http://localhost:${port}/dir/page`);

    expect($('#relative').prop('href')).toBe(
      `http://localhost:${port}/dir/link`,
    );
    expect($('#rooted').prop('href')).toBe(`http://localhost:${port}/link`);
  });

  it('should ignore `requestOptions.origin` and fetch from the requested URL', async () => {
    let otherOriginHit = false;
    const expectedPort = await createTestServer(
      'text/html',
      '<p>expected origin</p><a href="link">expected</a>',
    );
    const otherPort = await createTestServer(
      'text/html',
      '<p>other origin</p><a href="link">other</a>',
      (_req, res) => {
        otherOriginHit = true;
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<p>other origin</p><a href="link">other</a>');
      },
    );

    const $ = await cheerio.fromURL(
      `http://localhost:${expectedPort}/dir/page`,
      {
        requestOptions: {
          method: 'GET',
          origin: `http://localhost:${otherPort}`,
        },
      },
    );

    expect(otherOriginHit).toBe(false);
    expect($('p').text()).toBe('expected origin');
    expect($('a').prop('href')).toBe(
      `http://localhost:${expectedPort}/dir/link`,
    );
  });

  it('should preserve redirected `baseURI` when the global dispatcher already composes a redirect interceptor', async () => {
    const targetPort = await createTestServer(
      'text/html',
      '<p>target origin</p><a href="page">target</a>',
    );
    const originPort = await createTestServer('text/html', '', (_req, res) => {
      res.writeHead(302, {
        Location: `http://localhost:${targetPort}/final/path`,
      });
      res.end();
    });

    const originalDispatcher = getGlobalDispatcher();
    const customDispatcher = new Agent().compose(
      interceptors.redirect({ maxRedirections: 5 }),
    );
    setGlobalDispatcher(customDispatcher);

    try {
      const $ = await cheerio.fromURL(`http://localhost:${originPort}/start`);

      expect($('p').text()).toBe('target origin');
      expect($('a').prop('href')).toBe(
        `http://localhost:${targetPort}/final/page`,
      );
    } finally {
      setGlobalDispatcher(originalDispatcher);
      await customDispatcher.close();
    }
  });

  it.each([
    ['Client', (origin: string) => new Client(origin)],
    ['Pool', (origin: string) => new Pool(origin)],
    ['BalancedPool', (origin: string) => new BalancedPool(origin)],
    ['RoundRobinPool', (origin: string) => new RoundRobinPool(origin)],
    ['H2CClient', (origin: string) => new H2CClient(origin)],
    [
      'composed Client',
      (origin: string) =>
        new Client(origin).compose(
          interceptors.redirect({ maxRedirections: 5 }),
        ),
    ],
    [
      'RetryAgent wrapping Client',
      (origin: string) => new RetryAgent(new Client(origin)),
    ],
    [
      'RetryAgent wrapping BalancedPool',
      (origin: string) => new RetryAgent(new BalancedPool(origin)),
    ],
  ])(
    'should not route to a fixed-origin global %s dispatcher',
    async (_name, createDispatcher) => {
      let wrongOriginHit = false;
      const targetPort = await createTestServer(
        'text/html',
        '<p>target origin</p><a href="page">target</a>',
      );
      const originPort = await createTestServer(
        'text/html',
        '',
        (_req, res) => {
          res.writeHead(302, {
            Location: `http://localhost:${targetPort}/final/path`,
          });
          res.end();
        },
      );
      const wrongPort = await createTestServer(
        'text/html',
        '<p>wrong origin</p>',
        (_req, res) => {
          wrongOriginHit = true;
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end('<p>wrong origin</p>');
        },
      );

      const originalDispatcher = getGlobalDispatcher();
      const fixedDispatcher = createDispatcher(`http://localhost:${wrongPort}`);
      setGlobalDispatcher(fixedDispatcher);

      try {
        const $ = await cheerio.fromURL(`http://localhost:${originPort}/start`);

        expect(wrongOriginHit).toBe(false);
        expect($('p').text()).toBe('target origin');
        expect($('a').prop('href')).toBe(
          `http://localhost:${targetPort}/final/page`,
        );
      } finally {
        setGlobalDispatcher(originalDispatcher);
        await fixedDispatcher.close();
      }
    },
  );

  it('should fall back for a custom composed wrapper around a fixed-origin dispatcher', async () => {
    let wrongOriginHit = false;
    const targetPort = await createTestServer(
      'text/html',
      '<p>target origin</p><a href="page">target</a>',
    );
    const originPort = await createTestServer('text/html', '', (_req, res) => {
      res.writeHead(302, {
        Location: `http://localhost:${targetPort}/final/path`,
      });
      res.end();
    });
    const wrongPort = await createTestServer(
      'text/html',
      '<p>wrong origin</p>',
      (_req, res) => {
        wrongOriginHit = true;
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<p>wrong origin</p>');
      },
    );

    const originalDispatcher = getGlobalDispatcher();
    const fixedClient = new Client(`http://localhost:${wrongPort}`);
    const wrappedDispatcher = {
      dispatch: fixedClient.dispatch.bind(fixedClient),
      compose: fixedClient.compose.bind(fixedClient),
    } as unknown as Dispatcher;
    setGlobalDispatcher(wrappedDispatcher);

    try {
      const $ = await cheerio.fromURL(`http://localhost:${originPort}/start`);

      expect(wrongOriginHit).toBe(false);
      expect($('p').text()).toBe('target origin');
      expect($('a').prop('href')).toBe(
        `http://localhost:${targetPort}/final/page`,
      );
    } finally {
      setGlobalDispatcher(originalDispatcher);
      await fixedClient.close();
    }
  });

  it('should fall back for a fixed-origin Client from another Undici copy', async () => {
    let wrongOriginHit = false;
    const targetPort = await createTestServer(
      'text/html',
      '<p>target origin</p><a href="page">target</a>',
    );
    const originPort = await createTestServer('text/html', '', (_req, res) => {
      res.writeHead(302, {
        Location: `http://localhost:${targetPort}/final/path`,
      });
      res.end();
    });
    const wrongPort = await createTestServer(
      'text/html',
      '<p>wrong origin</p>',
      (_req, res) => {
        wrongOriginHit = true;
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<p>wrong origin</p>');
      },
    );

    const otherUndici = loadFreshUndici();
    expect(otherUndici.Client).not.toBe(Client);

    const originalDispatcher = getGlobalDispatcher();
    const foreignClient = new otherUndici.Client(
      `http://localhost:${wrongPort}`,
    );
    expect(foreignClient).not.toBeInstanceOf(Client);
    otherUndici.setGlobalDispatcher(foreignClient);

    try {
      const $ = await cheerio.fromURL(`http://localhost:${originPort}/start`);

      expect(wrongOriginHit).toBe(false);
      expect($('p').text()).toBe('target origin');
      expect($('a').prop('href')).toBe(
        `http://localhost:${targetPort}/final/page`,
      );
    } finally {
      setGlobalDispatcher(originalDispatcher);
      await foreignClient.close();
    }
  });

  it('should reuse a ProxyAgent from another Undici copy', async () => {
    let proxyHit = false;
    const targetPort = await createTestServer(
      'text/html',
      '<p>target origin</p>',
    );
    const proxyPort = await createTestServer(
      'text/html',
      '<p>via proxy</p>',
      (req, res) => {
        proxyHit = req.url === `http://localhost:${targetPort}/page`;
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<p>via proxy</p>');
      },
    );

    const otherUndici = loadFreshUndici();
    expect(otherUndici.ProxyAgent).not.toBe(ProxyAgent);

    const originalDispatcher = getGlobalDispatcher();
    const foreignProxyAgent = new otherUndici.ProxyAgent(
      `http://localhost:${proxyPort}`,
    );
    expect(foreignProxyAgent).not.toBeInstanceOf(ProxyAgent);
    otherUndici.setGlobalDispatcher(foreignProxyAgent);

    try {
      const $ = await cheerio.fromURL(`http://localhost:${targetPort}/page`);

      expect(proxyHit).toBe(true);
      expect($('p').text()).toBe('via proxy');
    } finally {
      setGlobalDispatcher(originalDispatcher);
      await foreignProxyAgent.close();
    }
  });

  it('should reuse MockAgent and fall back for RetryAgent wrapping Agent', async () => {
    const originalDispatcher = getGlobalDispatcher();
    const mockAgent = new MockAgent();
    mockAgent.disableNetConnect();
    mockAgent
      .get('http://origin.example')
      .intercept({ path: '/start', method: 'GET' })
      .reply(302, '', {
        headers: { location: 'http://target.example/final/path' },
      });
    mockAgent
      .get('http://target.example')
      .intercept({ path: '/final/path', method: 'GET' })
      .reply(200, '<p>mock target</p><a href="page">target</a>', {
        headers: { 'content-type': 'text/html' },
      });
    setGlobalDispatcher(mockAgent);

    try {
      const $ = await cheerio.fromURL('http://origin.example/start');
      expect($('p').text()).toBe('mock target');
      expect($('a').prop('href')).toBe('http://target.example/final/page');
    } finally {
      setGlobalDispatcher(originalDispatcher);
      await mockAgent.close();
    }

    const port = await createTestServer('text/html', '<p>retried</p>');
    const retryAgent = new RetryAgent(new Agent());
    const composeSpy = vi.spyOn(retryAgent, 'compose');
    setGlobalDispatcher(retryAgent);

    try {
      const $ = await cheerio.fromURL(`http://localhost:${port}/page`);
      expect(composeSpy).not.toHaveBeenCalled();
      expect($('p').text()).toBe('retried');
    } finally {
      setGlobalDispatcher(originalDispatcher);
      await retryAgent.close();
    }
  });

  it.each([
    [
      'local RetryAgent wrapping foreign Client',
      (otherUndici: typeof undici, origin: string) =>
        new RetryAgent(new otherUndici.Client(origin)),
    ],
    [
      'foreign RetryAgent wrapping local Client',
      (otherUndici: typeof undici, origin: string) =>
        new otherUndici.RetryAgent(new Client(origin)),
    ],
  ])('should fall back for mixed-copy %s', async (_name, createDispatcher) => {
    let wrongOriginHit = false;
    const targetPort = await createTestServer(
      'text/html',
      '<p>target origin</p><a href="page">target</a>',
    );
    const originPort = await createTestServer('text/html', '', (_req, res) => {
      res.writeHead(302, {
        Location: `http://localhost:${targetPort}/final/path`,
      });
      res.end();
    });
    const wrongPort = await createTestServer(
      'text/html',
      '<p>wrong origin</p>',
      (_req, res) => {
        wrongOriginHit = true;
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<p>wrong origin</p>');
      },
    );

    const otherUndici = loadFreshUndici();
    expect(otherUndici.Client).not.toBe(Client);
    expect(otherUndici.RetryAgent).not.toBe(RetryAgent);

    const originalDispatcher = getGlobalDispatcher();
    const mixedRetryAgent = createDispatcher(
      otherUndici,
      `http://localhost:${wrongPort}`,
    );
    const hasMarker = Object.getOwnPropertySymbols(mixedRetryAgent).some(
      (symbol) => {
        const value = (mixedRetryAgent as unknown as Record<symbol, unknown>)[
          symbol
        ];
        return (
          (symbol.description === 'url' && value != null) ||
          (symbol.description === 'originless' && value === true)
        );
      },
    );
    expect(hasMarker).toBe(false);
    setGlobalDispatcher(mixedRetryAgent);

    try {
      const $ = await cheerio.fromURL(`http://localhost:${originPort}/start`);

      expect(wrongOriginHit).toBe(false);
      expect($('p').text()).toBe('target origin');
      expect($('a').prop('href')).toBe(
        `http://localhost:${targetPort}/final/page`,
      );
    } finally {
      setGlobalDispatcher(originalDispatcher);
      await mixedRetryAgent.close();
    }
  });

  it('should fall back when the global dispatcher does not implement `compose`', async () => {
    const targetPort = await createTestServer(
      'text/html',
      '<p>target origin</p><a href="page">target</a>',
    );
    const originPort = await createTestServer('text/html', '', (_req, res) => {
      res.writeHead(302, {
        Location: `http://localhost:${targetPort}/final/path`,
      });
      res.end();
    });

    const originalDispatcher = getGlobalDispatcher();
    const minimalDispatcher = {
      dispatch() {
        throw new Error('Should not use compose-less dispatcher');
      },
    } as unknown as Dispatcher;
    setGlobalDispatcher(minimalDispatcher);

    try {
      const $ = await cheerio.fromURL(`http://localhost:${originPort}/start`);

      expect($('p').text()).toBe('target origin');
      expect($('a').prop('href')).toBe(
        `http://localhost:${targetPort}/final/page`,
      );
    } finally {
      setGlobalDispatcher(originalDispatcher);
    }
  });
});
