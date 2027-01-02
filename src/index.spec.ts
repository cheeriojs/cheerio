import { once } from 'node:events';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { pipeline, Readable, Writable } from 'node:stream';

import { describe, expect, it, onTestFinished, vi } from 'vitest';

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

// Returns a stream that fails after its first chunk
function getFailingStream(chunk: string | Buffer) {
  let isFirst = true;
  return new Readable({
    encoding: typeof chunk === 'string' ? 'utf8' : undefined,
    read() {
      if (isFirst) {
        isFirst = false;
        this.push(chunk);
      } else {
        this.destroy(new Error('Source failed'));
      }
    },
  });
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

  it.each([{}, { xml: true }])(
    'should pass an error of the source to the callback (%o)',
    async (options) => {
      const { promise, cb } = getPromise();

      pipeline(
        getFailingStream(TEST_HTML),
        cheerio.stringStream(options, cb),
        noop,
      );

      await expect(promise).rejects.toThrow('Source failed');
    },
  );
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

  it.each([{}, { xml: true }])(
    'should pass an error of the source to the callback (%o)',
    async (options) => {
      const { promise, cb } = getPromise();

      pipeline(
        getFailingStream(Buffer.from(TEST_HTML)),
        cheerio.decodeStream(options, cb),
        noop,
      );

      await expect(promise).rejects.toThrow('Source failed');
    },
  );
});

async function createTestServer(
  contentType: string,
  body: string | Buffer,
  handler: RequestListener = (_req, res) => {
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(body);
  },
): Promise<number> {
  const server = createServer(handler);
  onTestFinished(() => server[Symbol.asyncDispose]());

  server.listen(0);
  await once(server, 'listening');

  return (server.address() as AddressInfo).port;
}

describe('fromURL', () => {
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

  it('should reject once when the response breaks off', async () => {
    const port = await createTestServer('text/html', '', (_, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.write(TEST_HTML, () => res.destroy());
    });

    // Vitest also fails on an unhandled rejection of the other promise.
    await expect(cheerio.fromURL(`http://localhost:${port}`)).rejects.toThrow(
      'other side closed',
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

  it('should close its connections when it is done', async () => {
    const sockets: Socket[] = [];
    const targetPort = await createTestServer('text/html', '', (req, res) => {
      sockets.push(req.socket);
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(TEST_HTML);
    });
    const originPort = await createTestServer('text/html', '', (req, res) => {
      sockets.push(req.socket);
      res.writeHead(302, { Location: `http://localhost:${targetPort}/` });
      res.end();
    });

    await cheerio.fromURL(`http://localhost:${originPort}`);

    expect(sockets).toHaveLength(2);
    // An idle connection would stay open for several seconds.
    await vi.waitFor(() =>
      expect(sockets.every((socket) => socket.destroyed)).toBe(true),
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
    const otherPort = await createTestServer('text/html', '', (_req, res) => {
      otherOriginHit = true;
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<p>other origin</p>');
    });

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
});
