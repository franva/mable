import { Money } from './money.js';

const ACCOUNT_NUMBER_PATTERN = /^\d{16}$/;

export function isAccountNumber(text: string): boolean {
  return ACCOUNT_NUMBER_PATTERN.test(text);
}

/** A bank account whose balance can never drop below zero. */
export class Account {
  private currentBalance: Money;

  constructor(
    readonly accountNumber: string,
    openingBalance: Money,
  ) {
    if (!isAccountNumber(accountNumber)) {
      throw new RangeError(`Invalid account number: "${accountNumber}"`);
    }
    this.currentBalance = openingBalance;
  }

  get balance(): Money {
    return this.currentBalance;
  }

  canDebit(amount: Money): boolean {
    return !this.balance.isLessThan(amount);
  }

  canCredit(amount: Money): boolean {
    return this.balance.canAdd(amount);
  }

  /** Throws a RangeError, leaving the balance unchanged, on overdraft. */
  debit(amount: Money): void {
    this.currentBalance = this.balance.subtract(amount);
  }

  credit(amount: Money): void {
    this.currentBalance = this.balance.add(amount);
  }
}
