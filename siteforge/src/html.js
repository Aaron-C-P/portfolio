// Small text helpers with no imports, so any module can use them without creating an import cycle.

export const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** A phone number as wa.me wants it: digits only, with Jamaica's 1-876 added to local numbers. */
export function waDigits(n) {
  let d = String(n || '').replace(/\D/g, '');
  if (d.length === 7) d = '1876' + d; // local Jamaican number
  if (d.length === 10 && d.startsWith('876')) d = '1' + d;
  return d;
}
