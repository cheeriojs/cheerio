import { createServer, type RequestListener, type Server } from 'node:http';
import { Writable } from 'node:stream';

import {
  Agent,
  type Dispatcher,
  getGlobalDispatcher,
  interceptors,
  setGlobalDispatcher,
} from 'undici';
import { afterEach, describe, expect, it } from 'vitest';

import * as cheerio from './index.js';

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
    const targetPort = await createTestServer('text/html', '', (req, res) => {
      targetRequestUrl = req.url;
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<p>target origin</p><a href="page">target</a>');
    });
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

    expect(targetRequestUrl).toBe('/final/path');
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

  it('should strip the headers the global redirect interceptor strips on cross-origin redirects', async () => {
    let originApiKey: unknown;
    let targetHeaders: Record<string, unknown> | undefined;
    const targetPort = await createTestServer('text/html', '', (req, res) => {
      targetHeaders = req.headers;
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<p>target origin</p>');
    });
    const originPort = await createTestServer('text/html', '', (req, res) => {
      originApiKey = req.headers['x-api-key'];
      res.writeHead(302, { Location: `http://localhost:${targetPort}/` });
      res.end();
    });

    const originalDispatcher = getGlobalDispatcher();
    const customDispatcher = new Agent().compose(
      interceptors.redirect({
        maxRedirections: 5,
        stripHeadersOnCrossOriginRedirect: ['x-api-key'],
      }),
    );
    setGlobalDispatcher(customDispatcher);

    try {
      const $ = await cheerio.fromURL(`http://localhost:${originPort}/start`, {
        requestOptions: { method: 'GET', headers: { 'x-api-key': 'secret' } },
      });

      expect(originApiKey).toBe('secret');
      expect($('p').text()).toBe('target origin');
      expect(targetHeaders).not.toHaveProperty('x-api-key');
    } finally {
      setGlobalDispatcher(originalDispatcher);
      await customDispatcher.close();
    }
  });

  it('should not follow a redirect the global redirect interceptor stops at', async () => {
    let targetHit = false;
    const targetPort = await createTestServer('text/html', '', (_req, res) => {
      targetHit = true;
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<p>target origin</p>');
    });
    const originPort = await createTestServer('text/html', '', (req, res) => {
      res.writeHead(302, {
        Location:
          req.url === '/start' ? '/next' : `http://localhost:${targetPort}/`,
      });
      res.end();
    });

    const originalDispatcher = getGlobalDispatcher();
    const customDispatcher = new Agent().compose(
      interceptors.redirect({
        maxRedirections: 1,
        stripHeadersOnCrossOriginRedirect: ['x-api-key'],
      }),
    );
    setGlobalDispatcher(customDispatcher);

    try {
      await expect(
        cheerio.fromURL(`http://localhost:${originPort}/start`, {
          requestOptions: {
            method: 'GET',
            headers: { 'x-api-key': 'secret' },
          },
        }),
      ).rejects.toMatchObject({
        statusCode: 302,
        headers: { location: `http://localhost:${targetPort}/` },
      });
      await expect(
        cheerio.fromURL(`http://localhost:${originPort}/start`, {
          requestOptions: { method: 'GET', responseHeaders: 'raw' },
        }),
      ).rejects.toMatchObject({
        statusCode: 302,
        headers: expect.arrayContaining([
          `http://localhost:${targetPort}/`,
        ]) as unknown,
      });
      expect(targetHit).toBe(false);
    } finally {
      setGlobalDispatcher(originalDispatcher);
      await customDispatcher.close();
    }
  });

  it('should keep the `location` of a non-redirect response when the global dispatcher has a redirect interceptor', async () => {
    const port = await createTestServer('text/html', '', (_req, res) => {
      res.writeEarlyHints({
        link: '</style.css>; rel=preload',
        location: '/hint',
      });
      res.writeHead(409, { Location: '/existing' });
      res.end();
    });
    let hintLocation: unknown;

    const originalDispatcher = getGlobalDispatcher();
    const customDispatcher = new Agent().compose(
      interceptors.redirect({ maxRedirections: 5 }),
    );
    setGlobalDispatcher(customDispatcher);

    try {
      await expect(
        cheerio.fromURL(`http://localhost:${port}/`, {
          requestOptions: {
            method: 'GET',
            onInfo: ({ headers }) => {
              hintLocation = headers['location'];
            },
          },
        }),
      ).rejects.toMatchObject({
        statusCode: 409,
        headers: { location: '/existing' },
      });
      expect(hintLocation).toBe('/hint');
    } finally {
      setGlobalDispatcher(originalDispatcher);
      await customDispatcher.close();
    }
  });

  it('should use a global dispatcher that only implements `dispatch`', async () => {
    const port = await createTestServer('text/html', TEST_HTML);
    const agent = new Agent();
    const paths: string[] = [];

    const originalDispatcher = getGlobalDispatcher();
    // `setGlobalDispatcher` only checks for a `dispatch` method.
    setGlobalDispatcher({
      dispatch(opts, handler) {
        paths.push(opts.path);
        return agent.dispatch(opts, handler);
      },
    } as Dispatcher);

    try {
      const $ = await cheerio.fromURL(`http://localhost:${port}/page`);

      expect(paths).toStrictEqual(['/page']);
      expect($('h1').text()).toBe('Hello World');
    } finally {
      setGlobalDispatcher(originalDispatcher);
      await agent.close();
    }
  });
});
