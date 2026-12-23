// @ts-check
// QR Form wire format & DOM population utilities.
// Spec: FORM:<key>[,<key>...]:<value>[;...];;

import Map from '@webreflection/utils/map';

const { create, entries } = Object;

const ESCAPE_RE = /([\\:;,])/g;
const UNESCAPE_RE = /\\([\s\S])/g;
const ENTRY_RE = /((?:\\[\s\S]|[^\\:;,])+(?:,(?:\\[\s\S]|[^\\:;,])+)*):((?:\\[\s\S]|[^\\;])*)(?:;(?!$)|$)/y;
const KEY_RE = /(?:\\[\s\S]|[^\\,])+/g;
const SKIP_TYPES = new Set(['hidden', 'file', 'submit', 'reset', 'button', 'image']);

/**
 * @internal
 * @typedef {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement} FormControl
 */

/** @param {string} str */
const escape = str => str.replace(ESCAPE_RE, '\\$1');

/** @param {string} str */
const unescape = str => str.replace(UNESCAPE_RE, '$1');

/** @type {() => never} */
const fail = () => {
  throw new TypeError('Invalid QR Form Code');
};

/**
 * Encode a key/value object into the `FORM:...;;` string format,
 * grouping keys that share the same value (`k1,k2:value`) to avoid
 * repeating values in the QR payload.
 *
 * @param {Record<string, unknown>} fields
 * @returns {string}
 */
export const encode = fields => {
  if (!fields || typeof fields !== 'object') fail();

  /** @type {Map<string, string[]>} */
  const groups = new Map;
  for (const [key, raw] of entries(fields)) {
    if (raw == null) continue;
    if (!key) fail();
    const strValue = String(raw);
    (groups.get(strValue) ?? groups.put(strValue, [])).push(escape(key));
  }

  if (!groups.size) fail();

  /** @type {string[]} */
  const pairs = [];
  for (const [strValue, keys] of groups)
    pairs.push(`${keys.join(',')}:${escape(strValue)}`);

  return `FORM:${pairs.join(';')};;`;
};

/**
 * Decode a `FORM:...;;` payload into a null-prototype dictionary.
 *
 * @param {string} text
 * @returns {Record<string, string>}
 */
export const decode = text => {
  if (typeof text !== 'string' || !text.startsWith('FORM:') || !text.endsWith(';;'))
    fail();

  const body = text.slice(5, -2);
  if (!body) fail();

  /** @type {Record<string, string>} */
  const fields = create(null);
  ENTRY_RE.lastIndex = 0;
  while (ENTRY_RE.lastIndex < body.length) {
    const match = ENTRY_RE.exec(body);
    if (!match) fail();
    const val = unescape(match[2]);
    for (const [rawKey] of match[1].matchAll(KEY_RE)) {
      const key = unescape(rawKey);
      if (key in fields) fail();
      fields[key] = val;
    }
  }
  return fields;
};

/** @param {Element} el */
const notify = el => {
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
};

/**
 * @param {Element | null | undefined} el
 * @returns {el is FormControl}
 */
const isWritableControl = el => {
  if (!el) return false;
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT') {
    const input = /** @type {HTMLInputElement} */ (el);
    return !input.disabled && !input.readOnly && !SKIP_TYPES.has((input.type || 'text').toLowerCase());
  }
  if (tag === 'TEXTAREA') {
    const textarea = /** @type {HTMLTextAreaElement} */ (el);
    return !textarea.disabled && !textarea.readOnly;
  }
  if (tag === 'SELECT') {
    const select = /** @type {HTMLSelectElement} */ (el);
    return !select.disabled;
  }
  return false;
};

/**
 * @param {Element | RadioNodeList} control
 * @param {string} value
 * @returns {boolean}
 */
const applyValue = (control, value) => {
  // RadioNodeList (multiple inputs sharing the same name)
  if (
    typeof RadioNodeList === 'function'
      ? control instanceof RadioNodeList
      : Array.isArray(control)
  ) {
    const list = /** @type {RadioNodeList} */ (control);
    let changed = false;
    for (let i = 0; i < list.length; i++) {
      const item = /** @type {Element} */ (list[i]);
      if (!isWritableControl(item)) continue;
      if (item.tagName?.toUpperCase() === 'INPUT') {
        const input = /** @type {HTMLInputElement} */ (item);
        const type = (input.type || '').toLowerCase();
        if (type === 'radio') {
          if (input.value === value) {
            input.checked = true;
            notify(input);
            changed = true;
          }
          continue;
        }
        if (type === 'checkbox') {
          input.checked = input.value === value || value === 'true' || value === 'on' || value === '1';
          notify(input);
          changed = true;
          continue;
        }
      }
      item.value = value;
      notify(item);
      changed = true;
    }
    return changed;
  }

  const el = /** @type {Element} */ (control);
  if (!isWritableControl(el)) return false;

  const tag = el.tagName?.toUpperCase();

  if (tag === 'SELECT') {
    const select = /** @type {HTMLSelectElement} */ (el);
    const options = select.options;
    if (options) {
      const lower = value.toLowerCase();
      const match =
        [...options].find(o => !o.disabled && o.value === value) ??
        [...options].find(o => !o.disabled && o.value.toLowerCase() === lower);
      if (!match) return false;
      select.value = match.value;
    } else {
      select.value = value;
    }
    notify(select);
    return true;
  }

  if (tag === 'INPUT') {
    const input = /** @type {HTMLInputElement} */ (el);
    const type = (input.type || 'text').toLowerCase();
    if (type === 'checkbox') {
      const truthy = value === 'true' || value === 'on' || value === '1' ||
        (input.value && input.value !== 'on' && value === input.value);
      input.checked = Boolean(truthy);
      notify(input);
      return true;
    }
    if (type === 'radio') {
      if (input.value === value) {
        input.checked = true;
        notify(input);
        return true;
      }
      return false;
    }
  }

  el.value = value;
  notify(el);
  return true;
};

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
export const populate = (form, fields) => {
  const elements = form?.elements;
  if (!elements || !fields) return [];

  /** @type {Map<string, FormControl[]>} */
  const byDataAttr = new Map;
  /** @type {Map<string, FormControl[]>} */
  const byLowerDataAttr = new Map;
  /** @type {Map<string, FormControl[]>} */
  const byLowerName = new Map;

  /**
   * @param {Map<string, FormControl[]>} map
   * @param {string} k
   * @param {FormControl} el
   */
  const push = (map, k, el) => {
    if (!k) return;
    (map.get(k) ?? map.put(k, [])).push(el);
  };

  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    if (!isWritableControl(el)) continue;
    const qrKey = el.dataset?.qrForm || el.getAttribute?.('data-qr-form');
    if (qrKey) {
      for (const token of qrKey.split(/[\s,]+/)) {
        push(byDataAttr, token, el);
        push(byLowerDataAttr, token.toLowerCase(), el);
      }
    }
    if (el.name) push(byLowerName, el.name.toLowerCase(), el);
  }

  /** @type {string[]} */
  const filled = [];
  /** @type {Set<Element | RadioNodeList>} */
  const touched = new Set;

  for (const [key, value] of entries(fields)) {
    let matched = false;

    // 1. Exact namedItem match
    const named = elements.namedItem(key);
    if (named && !touched.has(named)) {
      if (applyValue(named, value)) {
        touched.add(named);
        matched = true;
      }
    }

    // 2-3. Fallback matches (data-qr-form -> case-insensitive data-qr-form / name)
    if (!matched) {
      const lower = key.toLowerCase();
      const candidates =
        byDataAttr.get(key) ??
        byLowerDataAttr.get(lower) ??
        byLowerName.get(lower);
      if (candidates) {
        for (const el of candidates) {
          if (touched.has(el)) continue;
          if (applyValue(el, value)) {
            touched.add(el);
            matched = true;
          }
        }
      }
    }

    if (matched) filled.push(key);
  }

  return filled;
};
