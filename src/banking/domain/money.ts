// Matches a non-negative amount with an optional one- or two-digit decimal part.
const AMOUNT_PATTERN = /^(\d+)(?:\.(\d{1,2}))?$/;
const CENTS_PER_UNIT = 100;

/**
 * A non-negative amount of money, held as integer cents so that arithmetic
 * never suffers from floating-point rounding.
 */
export class Money {
  private constructor(readonly cents: number) {}

  static fromCents(cents: number): Money {
    if (!Number.isSafeInteger(cents) || cents < 0) {
      throw new RangeError(`Invalid number of cents: ${cents}`);
    }
    return new Money(cents);
  }

  /** Reads a decimal string such as "320.50" without going through a float. */
  static parse(text: string): Money {
    const match = AMOUNT_PATTERN.exec(text);
    if (!match) {
      throw new RangeError(`Invalid amount: "${text}"`);
    }
    // Skip the full match; capture whole units and default a missing fraction to ''.
    // "320.50" → ["320.50", "320", "50"]
    // "320" → ["320", "320", undefined]
    const [, units, fraction = ''] = match;
    const cents =
      Number(units) * CENTS_PER_UNIT + Number(fraction.padEnd(2, '0'));
    return Money.fromCents(cents);
  }

  canAdd(other: Money): boolean {
    return Number.isSafeInteger(this.cents + other.cents);
  }

  add(other: Money): Money {
    return Money.fromCents(this.cents + other.cents);
  }

  subtract(other: Money): Money {
    return Money.fromCents(this.cents - other.cents);
  }

  isLessThan(other: Money): boolean {
    return this.cents < other.cents;
  }

  isZero(): boolean {
    return this.cents === 0;
  }

  toString(): string {
    const units = Math.trunc(this.cents / CENTS_PER_UNIT);
    const fraction = String(this.cents % CENTS_PER_UNIT).padStart(2, '0');
    return `${units}.${fraction}`;
  }
}
