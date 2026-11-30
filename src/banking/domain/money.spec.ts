import { Money } from './money.js';

describe('Money', () => {
  describe('parse', () => {
    it.each([
      ['5000.00', 500000],
      ['320.5', 32050],
      ['25', 2500],
      ['0.07', 7],
      ['1.15', 115],
    ])('reads "%s" as %i cents', (text, cents) => {
      expect(Money.parse(text).cents).toBe(cents);
    });

    it.each(['', 'abc', '-1.00', '1.234', '1,000.00', '1e3', '.50', '5.'])(
      'rejects "%s"',
      (text) => {
        expect(() => Money.parse(text)).toThrow(RangeError);
      },
    );

    it('rejects an amount too large to hold exactly', () => {
      expect(() => Money.parse('90071992547409.92')).toThrow(RangeError);
    });
  });

  describe('toString', () => {
    it.each([
      [0, '0.00'],
      [7, '0.07'],
      [32050, '320.50'],
      [4867950, '48679.50'],
    ])('shows %i cents as "%s"', (cents, text) => {
      expect(Money.fromCents(cents).toString()).toBe(text);
    });
  });

  describe('arithmetic', () => {
    it('adds without floating-point error', () => {
      const sum = Money.parse('0.10').add(Money.parse('0.20'));

      // in JavaScript/Typescript, 0.1 + 0.2 === 0.30000000000000004
      expect(sum.toString()).toBe('0.30');
    });

    it('subtracts without floating-point error', () => {
      const rest = Money.parse('10000.00').subtract(Money.parse('25.60'));

      expect(rest.toString()).toBe('9974.40');
    });

    it('never goes below zero', () => {
      const one = Money.parse('1.00');

      expect(() => one.subtract(Money.parse('1.01'))).toThrow(RangeError);
    });

    it('knows when a sum would be too large to hold exactly', () => {
      const largest = Money.fromCents(Number.MAX_SAFE_INTEGER);

      expect(largest.canAdd(Money.fromCents(1))).toBe(false);
    });
  });
});
