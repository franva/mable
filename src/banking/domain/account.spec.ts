import { Account } from './account.js';
import { Money } from './money.js';

describe('Account', () => {
  const accountWith = (balance: string) =>
    new Account('1111234522226789', Money.parse(balance));

  it.each(['', '111123452222678', '11112345222267890', '111123452222678A'])(
    'requires a 16 digit account number, not "%s"',
    (accountNumber) => {
      expect(() => new Account(accountNumber, Money.parse('1.00'))).toThrow(
        RangeError,
      );
    },
  );

  it('reduces the balance on a debit', () => {
    const account = accountWith('100.00');

    account.debit(Money.parse('30.00'));

    expect(account.balance.toString()).toBe('70.00');
  });

  it('increases the balance on a credit', () => {
    const account = accountWith('100.00');

    account.credit(Money.parse('30.00'));

    expect(account.balance.toString()).toBe('130.00');
  });

  it('allows a debit of the whole balance', () => {
    const account = accountWith('100.00');

    account.debit(Money.parse('100.00'));

    expect(account.balance.toString()).toBe('0.00');
  });

  it('refuses a debit that would overdraw, keeping the balance', () => {
    const account = accountWith('100.00');
    const tooMuch = Money.parse('100.01');

    expect(account.canDebit(tooMuch)).toBe(false);
    expect(() => account.debit(tooMuch)).toThrow(RangeError);
    expect(account.balance.toString()).toBe('100.00');
  });
});
