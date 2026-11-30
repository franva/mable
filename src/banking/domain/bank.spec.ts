import { Account } from './account.js';
import { Bank, DuplicateAccountError, RejectionReason } from './bank.js';
import { Money } from './money.js';
import { Transfer } from './transfer.js';

describe('Bank', () => {
  const ALICE = '1111111111111111';
  const BOB = '2222222222222222';
  const NOBODY = '9999999999999999';

  let bank: Bank;

  beforeEach(() => {
    bank = new Bank([
      new Account(ALICE, Money.parse('100.00')),
      new Account(BOB, Money.parse('50.00')),
    ]);
  });

  const transfer = (from: string, to: string, amount: string) =>
    new Transfer(from, to, Money.parse(amount));

  const balances = () =>
    bank.accounts.map((account) => account.balance.toString());

  it('moves money from one account to the other', () => {
    const rejection = bank.execute(transfer(ALICE, BOB, '30.00'));

    expect(rejection).toBeUndefined();
    expect(balances()).toEqual(['70.00', '80.00']);
  });

  it('applies each transfer to the result of the previous one', () => {
    bank.execute(transfer(ALICE, BOB, '100.00'));

    const rejection = bank.execute(transfer(BOB, ALICE, '150.00'));

    expect(rejection).toBeUndefined();
    expect(balances()).toEqual(['150.00', '0.00']);
  });

  it.each<[RejectionReason, string, string, string]>([
    ['UNKNOWN_SOURCE_ACCOUNT', NOBODY, BOB, '1.00'],
    ['UNKNOWN_DESTINATION_ACCOUNT', ALICE, NOBODY, '1.00'],
    ['SAME_ACCOUNT', ALICE, ALICE, '1.00'],
    ['NON_POSITIVE_AMOUNT', ALICE, BOB, '0.00'],
    ['INSUFFICIENT_FUNDS', ALICE, BOB, '100.01'],
  ])('rejects with %s and changes nothing', (reason, from, to, amount) => {
    const rejection = bank.execute(transfer(from, to, amount));

    expect(rejection).toBe(reason);
    expect(balances()).toEqual(['100.00', '50.00']);
  });

  it('does not take money that the destination cannot hold', () => {
    const full = new Account(BOB, Money.fromCents(Number.MAX_SAFE_INTEGER));
    bank = new Bank([new Account(ALICE, Money.parse('1.00')), full]);

    const rejection = bank.execute(transfer(ALICE, BOB, '1.00'));

    expect(rejection).toBe('BALANCE_LIMIT_EXCEEDED');
    expect(balances()[0]).toBe('1.00');
  });

  it('refuses two accounts with the same number', () => {
    const account = new Account(ALICE, Money.parse('1.00'));

    expect(() => new Bank([account, account])).toThrow(
      new DuplicateAccountError(ALICE),
    );
  });
});
