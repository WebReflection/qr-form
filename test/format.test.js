import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode, populate } from '../format.js';

describe('encode / decode', () => {
  it('round-trips basic key/value pairs', () => {
    const input = {
      iban: 'IT60X0542811101000000123456',
      bic: 'BCITITMM',
      beneficiary: 'Mario Rossi',
    };
    const text = encode(input);
    assert.equal(text, 'FORM:iban:IT60X0542811101000000123456;bic:BCITITMM;beneficiary:Mario Rossi;;');
    assert.deepEqual({ ...decode(text) }, input);
  });

  it('groups keys sharing the same value with commas', () => {
    const iban = 'IT60X0542811101000000123456';
    const text = encode({
      beneficiary_iban: iban,
      iban,
      iban_beneficiario: iban,
      conto: iban,
      country: 'IT',
      billing_country: 'IT',
    });
    assert.equal(
      text,
      `FORM:beneficiary_iban,iban,iban_beneficiario,conto:${iban};country,billing_country:IT;;`
    );
    const parsed = decode(text);
    assert.equal(parsed.beneficiary_iban, iban);
    assert.equal(parsed.iban, iban);
    assert.equal(parsed.iban_beneficiario, iban);
    assert.equal(parsed.conto, iban);
    assert.equal(parsed.country, 'IT');
    assert.equal(parsed.billing_country, 'IT');
  });

  it('escapes and unescapes special characters, trailing \\, ;, newlines, $, and UTF-8', () => {
    const input = {
      'a:b;c\\d,e': 'val:with;semi\\and,comma',
      'a\\': 'same',
      'b': 'same',
      price: '$100',
      trailingBackslash: 'C:\\Users\\Mario\\',
      trailingSemi: 'end;',
      multiline: 'Via Roma 1\n20121 Milano',
      unicode: 'Caffè €100 — Müller',
      empty: '',
    };
    const text = encode(input);
    assert.deepEqual({ ...decode(text) }, input);
  });

  it('coerces primitives and skips null/undefined', () => {
    const text = encode({ a: 42, b: true, c: null, d: undefined });
    assert.equal(text, 'FORM:a:42;b:true;;');
    assert.deepEqual({ ...decode(text) }, { a: '42', b: 'true' });
  });

  it('returns a null-prototype object safe from prototype pollution', () => {
    const parsed = decode('FORM:__proto__:evil;constructor:bad;iban:IT60;;');
    assert.equal(Object.getPrototypeOf(parsed), null);
    assert.equal(parsed['__proto__'], 'evil');
    assert.equal(parsed.constructor, 'bad');
    assert.equal(parsed.iban, 'IT60');
  });

  it('rejects malformed payloads with TypeError', () => {
    const invalid = [
      '',
      'MECARD:N:Mario;;',
      'FORM:;;',
      'FORM:a:1;',
      'FORM:a:1;;;',
      'FORM:a:1;;extra',
      'FORM:a:1;;b:2;;',
      'FORM:no_colon;;',
      'FORM::empty_key;;',
      'FORM:,a:1;;',
      'FORM:a,:1;;',
      'FORM:a,,b:1;;',
      'FORM:a,a:1;;',
      'FORM:a:1;a:2;;',
      'FORM:a:1;b,a:2;;',
      'FORM:a:foo\\;;',
      'FORM:a:foo\\\\\\;;',
    ];
    for (const bad of invalid) {
      assert.throws(() => decode(bad), TypeError, `Expected failure for: ${bad}`);
    }
    assert.throws(() => encode({}), TypeError);
    assert.throws(() => encode(null), TypeError);
    assert.throws(() => encode({ '': 'x' }), TypeError);
  });
});

describe('populate', () => {
  const makeInput = ({
    tagName = 'INPUT',
    type = 'text',
    name = '',
    value = '',
    disabled = false,
    readOnly = false,
    qrForm = '',
  }) => {
    const events = [];
    return {
      tagName,
      type,
      name,
      value,
      checked: false,
      disabled,
      readOnly,
      dataset: qrForm ? { qrForm } : {},
      getAttribute(attr) {
        return attr === 'data-qr-form' ? qrForm : null;
      },
      dispatchEvent(ev) {
        events.push(ev.type);
        return true;
      },
      events,
    };
  };

  const makeForm = controls => {
    const byName = new Map();
    for (const c of controls) {
      if (!c.name) continue;
      if (!byName.has(c.name)) byName.set(c.name, c);
      else {
        const cur = byName.get(c.name);
        const arr = Array.isArray(cur) ? cur : [cur];
        arr.push(c);
        arr.item = i => arr[i];
        byName.set(c.name, arr);
      }
    }
    const elements = Object.assign([...controls], {
      namedItem: name => byName.get(name) ?? null,
    });
    return { elements, action: 'https://bank.example/transfer', submit() {} };
  };

  it('matches by exact name, data-qr-form, and case-insensitive name without touching protected fields', () => {
    const iban = makeInput({ name: 'iban' });
    const legacy = makeInput({ name: 'fld_8492', qrForm: 'codice_fiscale' });
    const bic = makeInput({ name: 'SWIFT_BIC' });
    const hidden = makeInput({ name: 'csrf_token', type: 'hidden', value: 'secret' });
    const ro = makeInput({ name: 'amount', readOnly: true, value: '100.00' });
    const file = makeInput({ name: 'attachment', type: 'file' });
    const agree = makeInput({ name: 'newsletter', type: 'checkbox' });

    const form = makeForm([iban, legacy, bic, hidden, ro, file, agree]);
    const filled = populate(form, {
      iban: 'IT60X0542811101000000123456',
      codice_fiscale: 'RSSMRA85M01H501Z',
      swift_bic: 'BCITITMM',
      csrf_token: 'HACKED',
      amount: '0.01',
      attachment: '/etc/passwd',
      action: 'https://evil.example',
      newsletter: 'true',
    });

    assert.equal(iban.value, 'IT60X0542811101000000123456');
    assert.equal(legacy.value, 'RSSMRA85M01H501Z');
    assert.equal(bic.value, 'BCITITMM');
    assert.equal(agree.checked, true);
    assert.deepEqual(iban.events, ['input', 'change']);

    assert.equal(hidden.value, 'secret');
    assert.equal(ro.value, '100.00');
    assert.equal(file.value, '');
    assert.equal(form.action, 'https://bank.example/transfer');
    assert.deepEqual(filled, ['iban', 'codice_fiscale', 'swift_bic', 'newsletter']);
  });

  it('populates <select> only when a non-disabled matching option exists', () => {
    const country = {
      ...makeInput({ tagName: 'SELECT', name: 'country', value: 'DE' }),
      options: [
        { value: 'DE', disabled: false },
        { value: 'IT', disabled: false },
        { value: 'XX', disabled: true },
      ],
    };
    const form = makeForm([country]);

    // Unknown or disabled values do not corrupt the current selection
    assert.deepEqual(populate(form, { country: 'ZZ' }), []);
    assert.equal(country.value, 'DE');
    assert.deepEqual(populate(form, { country: 'XX' }), []);
    assert.equal(country.value, 'DE');

    // Matching option (including case-insensitive) updates value & fires events
    assert.deepEqual(populate(form, { country: 'it' }), ['country']);
    assert.equal(country.value, 'IT');
    assert.deepEqual(country.events, ['input', 'change']);
  });
});
