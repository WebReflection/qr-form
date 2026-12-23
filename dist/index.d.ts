export type FormControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
/**
 * Encode a key/value object into the `FORM:...;;` string format,
 * grouping keys that share the same value (`k1,k2:value`) to avoid
 * repeating values in the QR payload.
 *
 * @param {Record<string, unknown>} fields
 * @returns {string}
 */
export declare const encode: (fields: Record<string, unknown>) => string;
/**
 * Decode a `FORM:...;;` payload into a null-prototype dictionary.
 *
 * @param {string} text
 * @returns {Record<string, string>}
 */
export declare const decode: (text: string) => Record<string, string>;
/**
 * Populate matching controls inside an HTMLFormElement from decoded fields.
 * Lookup priority per field key:
 *   1. Exact `form.elements.namedItem(key)` (`name` or `id`)
 *   2. Explicit `[data-qr-form]` attribute match
 *   3. Case-insensitive `name` match
 *
 * Skips disabled, readOnly, hidden, file, and button-type inputs.
 * Returns the list of field keys that populated at least one control.
 *
 * @param {HTMLFormElement} form
 * @param {Record<string, string>} fields
 * @returns {string[]}
 */
export declare const populate: (form: HTMLFormElement, fields: Record<string, string>) => string[];
export type BarcodeOptions = import('@webreflection/barcode/main').BarcodeOptions;
export type RenderOptions = import('@webreflection/barcode/main').RenderOptions;
export type ScanOptions = import('@webreflection/barcode/main').ScanOptions;
export type QRFormInput = Record<string, unknown>;
export type QRFormFields = Record<string, string>;
export type QRFormSession = {
    render: (fields: QRFormInput, options?: RenderOptions) => Promise<SVGSVGElement | null>;
    scan: (form?: HTMLFormElement | null, options?: ScanOptions) => Promise<QRFormFields | undefined>;
    worker: Worker;
};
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
export declare const create: (options?: BarcodeOptions) => QRFormSession;
/**
 * Render a QR Form SVG from a key/value object using the default session.
 * @param {QRFormInput} fields
 * @param {RenderOptions} [options]
 * @returns {Promise<SVGSVGElement | null>}
 */
export declare const render: (fields: QRFormInput, options?: RenderOptions) => Promise<SVGSVGElement | null>;
/**
 * Scan a QR Form code and optionally populate matching controls in `form`.
 * Resolves to the decoded null-prototype dictionary, or `undefined` if cancelled/aborted.
 * @param {HTMLFormElement | null} [form]
 * @param {ScanOptions} [options]
 * @returns {Promise<QRFormFields | undefined>}
 */
export declare const scan: (form?: HTMLFormElement | null, options?: ScanOptions) => Promise<QRFormFields | undefined>;
