// @ts-check
// QR Form: fill any Web form through a static MeCard-style QR code.
// Spec: FORM:<FIELD-NAME>[,<FIELD-NAME>...]:<VALUE>[;...];;

import barcode from '@webreflection/barcode/main';
import { encode, decode, populate } from './format.js';

export { encode, decode, populate };

/**
 * @typedef {import('@webreflection/barcode/main').BarcodeOptions} BarcodeOptions
 * @typedef {import('@webreflection/barcode/main').RenderOptions} RenderOptions
 * @typedef {import('@webreflection/barcode/main').ScanOptions} ScanOptions
 * @typedef {Record<string, unknown>} QRFormInput
 * @typedef {Record<string, string>} QRFormFields
 * @typedef {{
 *   render: (fields: QRFormInput, options?: RenderOptions) => Promise<SVGSVGElement | null>,
 *   scan: (form?: HTMLFormElement | null, options?: ScanOptions) => Promise<QRFormFields | undefined>,
 *   worker: Worker,
 * }} QRFormSession
 */

/**
 * Create a dedicated QR Form session with custom `@webreflection/barcode` options
 * (for example a same-origin `worker` URL when loading from a CDN).
 *
 * @param {BarcodeOptions} [options]
 * @returns {QRFormSession}
 */
export const create = (options = {}) => {
  const { render: qrRender, scan: qrScan, worker } = barcode({
    type: 'qr',
    ...options,
  });

  /**
   * Render a QR Form SVG from a key/value object.
   * @param {QRFormInput} fields
   * @param {RenderOptions} [renderOptions]
   * @returns {Promise<SVGSVGElement | null>}
   */
  const render = (fields, renderOptions) => qrRender({
    symbology: 'qrcode',
    text: encode(fields),
  }, renderOptions);

  /**
   * Scan a QR Form code and optionally populate matching controls in `form`.
   * Resolves to the decoded null-prototype dictionary, or `undefined` if cancelled/aborted.
   * @param {HTMLFormElement | null} [form]
   * @param {ScanOptions} [scanOptions]
   * @returns {Promise<QRFormFields | undefined>}
   */
  const scan = async (form, scanOptions) => {
    const result = await qrScan(scanOptions);
    if (!result) return;
    const fields = decode(result.text);
    if (form) populate(form, fields);
    return fields;
  };

  return { render, scan, worker };
};

/** @type {QRFormSession | undefined} */
let session;
const getSession = () => (session ??= create());

/**
 * Render a QR Form SVG from a key/value object using the default session.
 * @param {QRFormInput} fields
 * @param {RenderOptions} [options]
 * @returns {Promise<SVGSVGElement | null>}
 */
export const render = (fields, options) => getSession().render(fields, options);

/**
 * Scan a QR Form code and optionally populate matching controls in `form`.
 * Resolves to the decoded null-prototype dictionary, or `undefined` if cancelled/aborted.
 * @param {HTMLFormElement | null} [form]
 * @param {ScanOptions} [options]
 * @returns {Promise<QRFormFields | undefined>}
 */
export const scan = (form, options) => getSession().scan(form, options);
