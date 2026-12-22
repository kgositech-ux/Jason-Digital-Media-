import crypto from 'node:crypto';
import { buildPayFastParamString } from '../utils/payfast.ts';

export function getPayFastProcessUrl(mode: string | undefined): string {
  return mode === 'live'
    ? 'https://www.payfast.co.za/eng/process'
    : 'https://sandbox.payfast.co.za/eng/process';
}

export function getPayFastValidateUrl(mode: string | undefined): string {
  return mode === 'live'
    ? 'https://www.payfast.co.za/eng/query/validate'
    : 'https://sandbox.payfast.co.za/eng/query/validate';
}

export function signPayFastFields(
  fields: Record<string, string | undefined>,
  passphrase?: string,
): string {
  const paramString = buildPayFastParamString(fields, passphrase);
  return crypto.createHash('md5').update(paramString).digest('hex');
}

export function verifyPayFastItnSignature(
  payload: Record<string, string | undefined>,
  passphrase?: string,
): boolean {
  const incomingSig = (payload.signature || '').trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(incomingSig)) {
    return false;
  }

  const expectedSig = signPayFastFields(payload, passphrase);
  const a = Buffer.from(incomingSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
