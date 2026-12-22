import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPayFastParamString,
  calculateOrderSummary,
  computeLicensePrice,
  phpUrlEncode,
} from './payfast';
import {
  getPayFastProcessUrl,
  signPayFastFields,
  verifyPayFastItnSignature,
} from '../server/payfastCrypto';

test('computeLicensePrice scales commercial license by 2.2x', () => {
  assert.equal(computeLicensePrice(48, 'personal'), 48);
  assert.equal(computeLicensePrice(48, 'commercial'), 105.6);
});

test('calculateOrderSummary enforces authoritative catalog prices and promo codes', () => {
  const summary = calculateOrderSummary({
    items: [
      {
        id: 'prod-editorial-systems-ebook',
        quantity: 1,
        licenseTier: 'personal',
        fallbackPrice: 0.01, // tampered client price ignored for known SKU
      },
    ],
    promoCode: 'STUDIO15',
  });

  assert.equal(summary.subtotalUsd, 48);
  assert.equal(summary.discountUsd, 7.2);
  assert.equal(summary.totalUsd, 40.8);
  assert.equal(summary.totalZar, 734.4);
  assert.equal(summary.appliedPromo, 'STUDIO15');
});

test('phpUrlEncode encodes spaces as plus signs and preserves PayFast format', () => {
  assert.equal(phpUrlEncode('Jason Digital Media!'), 'Jason+Digital+Media%21');
});

test('PayFast MD5 signature generation and ITN verification round-trip cleanly', () => {
  const fields = {
    merchant_id: '10000100',
    merchant_key: '46f0cd694581a',
    return_url: 'https://example.com/success',
    m_payment_id: 'JDM-1001',
    amount: '864.00',
    item_name: 'Editorial Systems Ebook',
  };
  const passphrase = 'test_passphrase_value';
  const paramStr = buildPayFastParamString(fields, passphrase);
  assert.match(paramStr, /item_name=Editorial\+Systems\+Ebook&passphrase=test_passphrase_value$/);

  const sig = signPayFastFields(fields, passphrase);
  assert.equal(sig.length, 32);

  assert.equal(verifyPayFastItnSignature({ ...fields, signature: sig }, passphrase), true);
  assert.equal(
    verifyPayFastItnSignature({ ...fields, amount: '1.00', signature: sig }, passphrase),
    false,
  );
  assert.equal(getPayFastProcessUrl('sandbox'), 'https://sandbox.payfast.co.za/eng/process');
  assert.equal(getPayFastProcessUrl('live'), 'https://www.payfast.co.za/eng/process');
});
