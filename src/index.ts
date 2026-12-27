/**
 * @file Batteries-included version of Cheerio. This module includes several
 *   convenience methods for loading documents from various sources.
 */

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

import { finished, Writable } from 'node:stream';

import {
  DecodeStream,
  decodeBuffer,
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
    defaultEncoding: opts?.xmlMode ? 'utf8' : 'windows-1252',
    ...options.encoding,
  });

  return load(str, opts);
}

function _stringStream(
  options: InternalOptions | undefined,
  cb: (err: Error | null | undefined, $: CheerioAPI) => void,
): Writable {
  if (options?._useHtmlParser2) {
    const parser = htmlparser2.createDocumentStream(
      (err, document) => cb(err, load(document, options)),
      options,
    );

    return new Writable({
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
  }

  options ??= {};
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
  encoding.defaultEncoding ??= opts?.xmlMode ? 'utf8' : 'windows-1252';

  const decodeStream = new DecodeStream(encoding);
  const loadStream = _stringStream(opts, cb);

  decodeStream.pipe(loadStream);

  return decodeStream;
}

type UndiciStreamOptions = Omit<
  undici.Dispatcher.RequestOptions<unknown>,
  'path'
>;

/** Options accepted by {@link fromURL}. */
export interface CheerioRequestOptions extends DecodeStreamOptions {
  /** The options passed to `undici`'s `stream` method. */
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
 * origins, and non-2xx responses are rejected. Requests go through undici's
 * global dispatcher, so a dispatcher set with undici 8's `setGlobalDispatcher`
 * (for example, a proxy agent) is used. A redirect interceptor on that
 * dispatcher follows redirects with its own settings and limit. undici turns a
 * redirect interceptor off when its `maxRedirections` is 0 or not set, and
 * `fromURL` then follows up to five redirects itself. If that dispatcher also
 * has a cache, a response it replays for a redirect within one origin carries
 * no final URL, and `baseURI` is the requested URL; pass `baseURI`, or use
 * `fetch()` and pass `response.url` as `baseURI` to `load()`.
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

  const { Dispatcher, errors, getGlobalDispatcher, interceptors } =
    await import('undici');

  // Add headers if none were supplied.
  const urlObject = typeof url === 'string' ? new URL(url) : url;
  const streamOptions = {
    headers: defaultRequestOptions.headers,
    path: urlObject.pathname + urlObject.search,
    ...requestOptions,
    origin: urlObject.origin,
  };

  /*
   * `setGlobalDispatcher` only requires a `dispatch` method, so the global
   * dispatcher may lack `compose` and `stream`. Wrap it in a dispatcher that
   * has them.
   */
  const globalDispatcher = getGlobalDispatcher();
  const dispatcher = new (class extends Dispatcher {
    override dispatch(
      opts: undici.Dispatcher.DispatchOptions,
      handler: undici.Dispatcher.DispatchHandler,
    ): boolean {
      return globalDispatcher.dispatch(opts, handler);
    }
  })();

  /*
   * A redirect interceptor on the global dispatcher follows redirects with its
   * own settings, such as headers to strip and its limit, and passes on only
   * the final response, so the history of `fromURL`'s interceptor ends with
   * the URL it requested. Keep the inner interceptor's history, which ends
   * with the final URL, and drop the `location` of a redirect it stopped at,
   * so that `fromURL`'s interceptor doesn't follow it either. The error for
   * that redirect keeps the headers as received.
   */
  let innerHistory: URL[] | undefined;
  let stoppedHeaders:
    | undici.Dispatcher.StreamFactoryData['headers']
    | undefined;
  const keepInnerHistory: undici.Dispatcher.DispatcherComposeInterceptor =
    (dispatch) => (opts, handler) =>
      dispatch(opts, {
        onRequestStart(controller, context?: { history?: URL[] }) {
          innerHistory = context?.history;
          handler.onRequestStart?.(controller, context);
        },
        onRequestUpgrade: (...args) => handler.onRequestUpgrade?.(...args),
        onResponseStart(controller, statusCode, headers, statusMessage) {
          if (innerHistory && statusCode >= 300 && statusCode < 400) {
            // With `responseHeaders: 'raw'`, undici reads the received headers.
            if (requestOptions.responseHeaders !== 'raw') {
              stoppedHeaders = headers;
            }
            headers = { ...headers, location: undefined };
          }
          handler.onResponseStart?.(
            controller,
            statusCode,
            headers,
            statusMessage,
          );
        },
        onResponseData: (...args) => handler.onResponseData?.(...args),
        onResponseEnd: (...args) => handler.onResponseEnd?.(...args),
        onResponseError: (...args) => handler.onResponseError?.(...args),
        onBodySent: (...args) => handler.onBodySent?.(...args),
        onRequestSent: (...args) => handler.onRequestSent?.(...args),
      });

  const promise = new Promise<CheerioAPI>((resolve, reject) => {
    undiciStream = dispatcher
      .compose(keepInnerHistory, interceptors.redirect({ maxRedirections: 5 }))
      .stream(streamOptions, (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          throw new errors.ResponseError('Response Error', res.statusCode, {
            headers: stoppedHeaders ?? res.headers,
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
        const baseURI = innerHistory?.at(-1) ?? history?.at(-1) ?? urlObject;

        const opts: DecodeStreamOptions = {
          encoding,
          // Set XML mode based on the MIME type.
          xmlMode: mimeType.isXML(),
          baseURI,
          ...cheerioOptions,
        };

        return decodeStream(opts, (err, $) => (err ? reject(err) : resolve($)));
      });
  });

  // Let's make sure the request is completed before returning the promise.
  await undiciStream;

  return promise;
}
