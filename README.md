# qr-form

<sup>**Social Media Photo by [Risto Kokkonen](https://unsplash.com/@risto_kokkonen) on [Unsplash](https://unsplash.com/) & augmented via Gemini Neon**</sup>

Fill any Web form by scanning a QR code.

**[Live Demo →](https://webreflection.github.io/qr-form/test/)**

Browser autofill only works on *your* device. When someone else needs to type your IBAN, BIC/SWIFT, tax ID, VAT, or billing details into *their* form, `qr-form` lets you show a static QR code that their form can scan and populate automatically — powered by [`@webreflection/barcode`](https://github.com/WebReflection/barcode).

## Format

A compact, MeCard-inspired text format:

```
FORM:<key>[,<key>...]:<value>[;...];;
```

- Keys sharing the same value are comma-grouped so aliases never repeat long values in the QR payload:
  ```
  FORM:iban,account_iban:DE89370400440532013000;bic,swift:COBADEFFXXX;beneficiary,organization:Acme Corp;;
  ```
- Special characters (`\`, `:`, `;`, `,`) are backslash-escaped; key/value casing is preserved verbatim.

## Usage

### Bundler / npm

```js
import 'qr-form/css'; // optional default camera scanner UI
import { render, scan } from 'qr-form';

// Generate a static QR SVG
const svg = await render({
  iban: 'DE89370400440532013000',
  account_iban: 'DE89370400440532013000',
  bic: 'COBADEFFXXX',
  swift: 'COBADEFFXXX',
  beneficiary: 'Acme Corp',
});
document.body.append(svg);

// Scan via camera and auto-fill matching fields in <form>
const fields = await scan(document.querySelector('form'));

// Or scan without a form (returns a null-prototype key/value map, or undefined if aborted)
const data = await scan();
```

### CDN

Browsers require `new Worker()` scripts to be same-origin. Keep a one-line shim next to your page:

```js
// worker.js (same-origin)
import 'https://cdn.jsdelivr.net/npm/qr-form/dist/worker.js';
```

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/qr-form/dist/css.css">
<script type="module">
  import { create } from 'https://cdn.jsdelivr.net/npm/qr-form/dist/index.js';

  const { render, scan } = create({ worker: './worker.js' });
  const fields = await scan(document.querySelector('form'));
</script>
```

## API

- **`render(fields, options?)`** → `Promise<SVGSVGElement | null>` — Encodes `fields` and renders a QR SVG (`options` forwarded to `@webreflection/barcode`).
- **`scan(form?, options?)`** → `Promise<Record<string, string> | undefined>` — Scans a QR code (camera by default, or `{ image }` for still images), populates matching controls in `form` if provided, and resolves with the decoded fields (or `undefined` on cancel/abort).
- **`create(options?)`** → `{ render, scan, worker }` — Creates a session with custom `@webreflection/barcode` options (e.g. `{ worker }`).
- **`encode(fields)` / `decode(text)` / `populate(form, fields)`** — Low-level format and DOM helpers.

### Form Matching

When `form` is passed to `scan(form)` or `populate(form, fields)`, fields match in order by:
1. Exact `form.elements.namedItem(key)` (`name` / `id`)
2. `[data-qr-form]` attribute (exact, then case-insensitive) — handy for legacy backend field names like `<input name="fld_01" data-qr-form="tax_id">`
3. Case-insensitive `name`

Disabled, `readonly`, `hidden`, `file`, and button-type inputs are never modified. Matching `<select>` controls only update when a non-disabled option matches, and bubbling `input`/`change` events are dispatched on every populated control.

## License

MIT
