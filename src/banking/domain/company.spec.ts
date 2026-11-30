import { Account } from './account.js';
import {
  Company,
  DuplicateAccountError,
  TransferRejection,
} from './company.js';
import { Money } from './money.js';
import { Transfer } from './transfer.js';

describe('Company', () => {
  const ALICE = '1111111111111111';
  const BOB = '2222222222222222';
  const NOBODY = '9999999999999999';

  const account = (accountNumber: string, balance: string) =>
    new Account(accountNumber, Money.parse(balance));

  const transfer = (from: string, to: string, amount: string) =>
    new Transfer(from, to, Money.parse(amount));

  let company: Company;

  beforeEach(() => {
    company = new Company('acme');
    company.replaceAccounts([account(ALICE, '100.00'), account(BOB, '50.00')]);
  });

  const balances = () =>
    company.accounts.map(({ balance }) => balance.toString());

  describe('accounts', () => {
    it('has none at first', () => {
      expect(new Company('globex').accounts).toEqual([]);
    });

    it('replaces all of them', () => {
      company.replaceAccounts([account(BOB, '1.00')]);

      expect(balances()).toEqual(['1.00']);
    });

    it('keeps the old ones when two new ones have the same number', () => {
      const twice = [account(ALICE, '1.00'), account(ALICE, '2.00')];

      expect(() => company.replaceAccounts(twice)).toThrow(
        new DuplicateAccountError(ALICE),
      );
      expect(balances()).toEqual(['100.00', '50.00']);
    });
  });

  describe('transfers', () => {
    it('moves money from one account to the other', () => {
      const rejection = company.execute(transfer(ALICE, BOB, '30.00'));

      expect(rejection).toBeUndefined();
      expect(balances()).toEqual(['70.00', '80.00']);
    });

    it('applies each transfer to the result of the previous one', () => {
      company.execute(transfer(ALICE, BOB, '100.00'));

      const rejection = company.execute(transfer(BOB, ALICE, '150.00'));

      expect(rejection).toBeUndefined();
      expect(balances()).toEqual(['150.00', '0.00']);
    });

    it.each<[TransferRejection, string, string, string]>([
      ['UNKNOWN_SOURCE_ACCOUNT', NOBODY, BOB, '1.00'],
      ['UNKNOWN_DESTINATION_ACCOUNT', ALICE, NOBODY, '1.00'],
      ['SAME_ACCOUNT', ALICE, ALICE, '1.00'],
      ['NON_POSITIVE_AMOUNT', ALICE, BOB, '0.00'],
      ['INSUFFICIENT_FUNDS', ALICE, BOB, '100.01'],
    ])('rejects with %s and changes nothing', (reason, from, to, amount) => {
      const rejection = company.execute(transfer(from, to, amount));

      expect(rejection).toBe(reason);
      expect(balances()).toEqual(['100.00', '50.00']);
    });

    it('does not take money that the destination cannot hold', () => {
      const full = new Account(BOB, Money.fromCents(Number.MAX_SAFE_INTEGER));
      company.replaceAccounts([account(ALICE, '1.00'), full]);

      const rejection = company.execute(transfer(ALICE, BOB, '1.00'));

      expect(rejection).toBe('BALANCE_LIMIT_EXCEEDED');
      expect(balances()[0]).toBe('1.00');
    });
  });

  describe('processed files', () => {
    it('remembers a recorded file', () => {
      expect(company.hasProcessed('abc')).toBe(false);

      company.recordProcessed('abc');

      expect(company.hasProcessed('abc')).toBe(true);
    });

    it('still remembers it after the accounts change', () => {
      company.recordProcessed('abc');

      company.replaceAccounts([account(BOB, '1.00')]);

      expect(company.hasProcessed('abc')).toBe(true);
    });
  });
});
