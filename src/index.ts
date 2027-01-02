/**
 * @file Batteries-included version of Cheerio. This module includes several
 *   convenience methods for loading documents from various sources.
 */

import { finished, pipeline, Writable } from 'node:stream';

import {
  decodeBuffer,
  DecodeStream,
  type SnifferOptions,
} from 'encoding-sniffer';
import * as htmlparser2 from 'htmlparser2';
import { adapter as htmlparser2Adapter } from 'parse5-htmlparser2-tree-adapter';
import { ParserStream as Parse5Stream } from 'parse5-parser-stream';
/*
 * `undici` is only needed by `fromURL`, and importing it costs around 60ms and
 * 8MB of heap. It is therefore loaded lazily, the same way `node:http` does it.
 */
import type * as undici from 'undici';
import { MIMEType } from 'whatwg-mimetype';

import { load } from './load-parse.js';
import type { CheerioAPI } from './load.js';
import {
  type CheerioOptions,
  flattenOptions,
  type InternalOptions,
} from './options.js';

export * from './load-parse.js';
export type {
  AnyNode,
  Cheerio,
  CheerioAPI,
  CheerioOptions,
  Document,
  Element,
  HTMLParser2Options,
  ParentNode,
} from './slim.js';
export { contains, merge } from './static.js';
export type * from './types.js';

/**
 * Sniffs the encoding of a buffer, then creates a querying function bound to a
 * document created from the buffer.
 *
 * @category Loading
 * @example
 *
 * ```js
 * import * as cheerio from 'cheerio';
 *
 * const buffer = fs.readFileSync('index.html');
 * const $ = cheerio.loadBuffer(buffer);
 * ```
 *
 * @param buffer - The buffer to sniff the encoding of.
 * @param options - The options to pass to Cheerio.
 * @returns The loaded document.
 */
export function loadBuffer(
  buffer: Buffer,
  options: DecodeStreamOptions = {},
): CheerioAPI {
  const opts = flattenOptions(options);
  const str = decodeBuffer(buffer, {
    defaultEncoding: opts.xmlMode ? 'utf8' : 'windows-1252',
    ...options.encoding,
  });

  return load(str, opts);
}

function _stringStream(
  options: InternalOptions,
  cb: (err: Error | null | undefined, $: CheerioAPI) => void,
): Writable {
  if (options._useHtmlParser2) {
    const handler = new htmlparser2.DomHandler(
      (err) => cb(err, load(handler.root, options)),
      options,
    );
    const parser = new htmlparser2.Parser(handler, options);

    const stream = new Writable({
      decodeStrings: false,
      write(chunk, _encoding, callback) {
        if (typeof chunk !== 'string') {
          throw new TypeError('Expected a string');
        }

        parser.write(chunk);
        callback();
      },
      final(callback) {
        parser.end();
        callback();
      },
    });

    // The handler only reports the end of the document, not a destroyed stream.
    finished(stream, (err) => {
      if (!err) return;
      cb(err, load(handler.root, options));
    });

    return stream;
  }

  options.treeAdapter ??= htmlparser2Adapter;

  if (options.scriptingEnabled !== false) {
    options.scriptingEnabled = true;
  }

  const stream = new Parse5Stream(options);

  finished(stream, (err) => cb(err, load(stream.document, options)));

  return stream;
}

/**
 * Creates a stream that parses a sequence of strings into a document.
 *
 * The stream is a `Writable` stream that accepts strings. When the stream is
 * finished, the callback is called with the loaded document.
 *
 * @category Loading
 * @example
 *
 * ```js
 * import * as cheerio from 'cheerio';
 * import * as fs from 'fs';
 *
 * const writeStream = cheerio.stringStream({}, (err, $) => {
 *   if (err) {
 *     // Handle error
 *   }
 *
 *   console.log($('h1').text());
 *   // Output: Hello, world!
 * });
 *
 * fs.createReadStream('my-document.html', { encoding: 'utf8' }).pipe(
 *   writeStream,
 * );
 * ```
 *
 * @param options - The options to pass to Cheerio.
 * @param cb - The callback to call when the stream is finished.
 * @returns The writable stream.
 */
export function stringStream(
  options: CheerioOptions,
  cb: (err: Error | null | undefined, $: CheerioAPI) => void,
): Writable {
  return _stringStream(flattenOptions(options), cb);
}

/** Options used by {@link decodeStream} for decoding incoming buffers. */
export interface DecodeStreamOptions extends CheerioOptions {
  encoding?: SnifferOptions;
}

/**
 * Parses a stream of buffers into a document.
 *
 * The stream is a `Writable` stream that accepts buffers. When the stream is
 * finished, the callback is called with the loaded document.
 *
 * @category Loading
 * @param options - The options to pass to Cheerio.
 * @param cb - The callback to call when the stream is finished.
 * @returns The writable stream.
 */
export function decodeStream(
  options: DecodeStreamOptions,
  cb: (err: Error | null | undefined, $: CheerioAPI) => void,
): Writable {
  const { encoding = {}, ...cheerioOptions } = options;
  const opts = flattenOptions(cheerioOptions);

  // Set the default encoding to UTF-8 for XML mode
  encoding.defaultEncoding ??= opts.xmlMode ? 'utf8' : 'windows-1252';

  const decodeStream = new DecodeStream(encoding);
  const loadStream = _stringStream(opts, cb);

  // Unlike `pipe()`, this passes errors on, so `cb` is called if the source fails.
  pipeline(decodeStream, loadStream, () => {
    // `cb` gets the error from `loadStream`.
  });

  return decodeStream;
}

type UndiciStreamOptions = Omit<
  undici.Dispatcher.RequestOptions<unknown>,
  'path'
> &
  undici.interceptors.RedirectInterceptorOpts;

/** Options accepted by {@link fromURL}. */
export interface CheerioRequestOptions extends DecodeStreamOptions {
  /** The options passed to `undici`'s `stream` method and redirect interceptor. */
  requestOptions?: UndiciStreamOptions;
}

const defaultRequestOptions: UndiciStreamOptions = {
  method: 'GET',
  // Set an Accept header
  headers: {
    accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
};

/**
 * `fromURL` loads a document from a URL.
 *
 * By default, up to five redirects are followed, including redirects to other
 * origins, and non-2xx responses are rejected.
 *
 * @category Loading
 * @example
 *
 * ```js
 * import * as cheerio from 'cheerio';
 *
 * const $ = await cheerio.fromURL('https://example.com');
 * ```
 *
 * @param url - The URL to load the document from.
 * @param options - The options to pass to Cheerio.
 * @returns The loaded document.
 */
export async function fromURL(
  url: string | URL,
  options: CheerioRequestOptions = {},
): Promise<CheerioAPI> {
  const {
    requestOptions = defaultRequestOptions,
    encoding = {},
    ...cheerioOptions
  } = options;
  let undiciStream: Promise<undici.Dispatcher.StreamData<unknown>> | undefined;

  // In Bun, plain `undici` is a built-in module whose `Agent` has no `compose`
  // or `close`. The file path loads the installed package.
  const { Agent, errors, interceptors } = await import('undici/index.js');

  // Add headers if none were supplied.
  const urlObject = typeof url === 'string' ? new URL(url) : url;
  const streamOptions = {
    headers: defaultRequestOptions.headers,
    path: urlObject.pathname + urlObject.search,
    ...requestOptions,
    origin: urlObject.origin,
  };

  // One connection per origin, so a redirect within an origin reuses it.
  const agent = new Agent({ connections: 1 });

  const promise = new Promise<CheerioAPI>((resolve, reject) => {
    undiciStream = agent
      .compose(interceptors.redirect({ maxRedirections: 5 }))
      .stream(streamOptions, (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          throw new errors.ResponseError('Response Error', res.statusCode, {
            headers: res.headers,
          });
        }

        const contentTypeHeader = res.headers['content-type'] ?? 'text/html';
        const mimeType = new MIMEType(
          Array.isArray(contentTypeHeader)
            ? contentTypeHeader[0]
            : contentTypeHeader,
        );

        if (!(mimeType.isHTML() || mimeType.isXML())) {
          throw new RangeError(
            `The content-type "${mimeType.essence}" is neither HTML nor XML.`,
          );
        }

        // Forward the charset from the header to the decodeStream.
        encoding.transportLayerEncodingLabel =
          mimeType.parameters.get('charset');

        /*
         * If we allow redirects, we will have entries in the history.
         * The last entry will be the final URL.
         */
        const history = (
          res.context as
            | {
                history?: URL[];
              }
            | undefined
        )?.history;
        // Set the `baseURI` to the final URL.
        const baseURI = history?.at(-1) ?? urlObject;

        const opts: DecodeStreamOptions = {
          encoding,
          // Set XML mode based on the MIME type.
          // oxlint-disable-next-line typescript/no-deprecated -- The caller's `xmlMode` below overrides this one, but not `xml`.
          xmlMode: mimeType.isXML(),
          baseURI,
          ...cheerioOptions,
        };

        return decodeStream(opts, (err, $) => (err ? reject(err) : resolve($)));
      });
  });

  try {
    // Let's make sure the request is completed before returning the promise.
    // If the response breaks off, both promises reject, so wait for them together.
    const [$] = await Promise.all([promise, undiciStream]);
    return $;
  } finally {
    await agent.close();
  }
}
