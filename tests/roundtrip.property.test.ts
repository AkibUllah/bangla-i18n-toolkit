import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { formatBDTFromPaisa, formatNumber } from '../src/currency';
import { parseLocalizedNumber, toBanglaDigits, toEnglishDigits } from '../src/numerals';
import { formatBDPhone, normalizeBDPhone } from '../src/phone';

const settings = { seed: 20261026, numRuns: 100 };
const grouping = fc.constantFrom(...(['indian', 'western', 'none'] as const));
const digits = fc.constantFrom(...(['en', 'bn'] as const));

describe('localized round trips', () => {
  it('preserves safe integers and amounts with up to two decimal places', () => {
    const integers = fc.integer({ min: Number.MIN_SAFE_INTEGER, max: Number.MAX_SAFE_INTEGER });
    const amounts = fc.integer({ min: -1e12, max: 1e12 }).map(cents => cents / 100);
    fc.assert(
      fc.property(fc.oneof(integers, amounts, fc.constant(-0)), grouping, digits, (n, group, style) => {
        const formatted = formatNumber(n, { grouping: group, digits: style });
        // Negative zero is displayed without a minus sign.
        expect(parseLocalizedNumber(formatted)).toBe(n === 0 ? 0 : n);
      }),
      settings,
    );
  });

  it('round-trips ASCII text and normalizes mixed digits without changing other characters', () => {
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 0, max: 9 }), (text, n) => {
        expect(toEnglishDigits(toBanglaDigits(text))).toBe(text);
        const mixed = `${text}৳${n}.${'০১২৩৪৫৬৭৮৯'[n]}`;
        expect(toEnglishDigits(toBanglaDigits(mixed))).toBe(`${text}৳${n}.${n}`);
      }),
      settings,
    );
  });

  it('keeps every paisa beyond the safe integer range', () => {
    const magnitude = fc.bigInt({ min: 2n ** 53n, max: 10n ** 30n });
    fc.assert(
      fc.property(magnitude, fc.boolean(), grouping, digits, (amount, negative, group, style) => {
        const paisa = negative ? -amount : amount;
        const text = formatBDTFromPaisa(paisa, { grouping: group, digits: style, symbol: 'none' });
        const plain = toEnglishDigits(text).replace(/,/g, '');
        expect(plain).toMatch(/^-?\d+\.\d{2}$/);
        expect(BigInt(plain.replace('.', ''))).toBe(paisa);
      }),
      settings,
    );
  });

  it('normalizes every phone style back to the same local number', () => {
    const prefix = fc.integer({ min: 13, max: 19 });
    const suffix = fc.integer({ min: 0, max: 99999999 });
    fc.assert(
      fc.property(prefix, suffix, (operator, subscriber) => {
        const local = `0${operator}${String(subscriber).padStart(8, '0')}`;
        for (const style of ['e164', 'international', 'local', 'compact'] as const) {
          const formatted = formatBDPhone(local, style);
          expect(normalizeBDPhone(formatted)).toBe(local);
          expect(normalizeBDPhone(toBanglaDigits(formatted))).toBe(local);
        }
      }),
      settings,
    );
  });
});
