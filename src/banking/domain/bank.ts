import { Account } from './account.js';
import { Transfer } from './transfer.js';

export type RejectionReason =
  | 'UNKNOWN_SOURCE_ACCOUNT'
  | 'UNKNOWN_DESTINATION_ACCOUNT'
  | 'SAME_ACCOUNT'
  | 'NON_POSITIVE_AMOUNT'
  | 'INSUFFICIENT_FUNDS'
  | 'BALANCE_LIMIT_EXCEEDED';

export class DuplicateAccountError extends Error {
  constructor(accountNumber: string) {
    super(`Duplicate account: ${accountNumber}`);
  }
}

/** The accounts of a single company and the rules for moving money. */
export class Bank {
  private readonly accountsByNumber = new Map<string, Account>();

  constructor(accounts: readonly Account[]) {
    for (const account of accounts) {
      this.open(account);
    }
  }

  get accounts(): Account[] {
    return [...this.accountsByNumber.values()];
  }

  /**
   * Applies a transfer completely or not at all.
   * Returns why it was rejected, or undefined when it was applied.
   * 
   * When with DB, we can do the changes in a transaction, and rollback if any of the checks fail.
   */
  execute({ from, to, amount }: Transfer): RejectionReason | undefined {
    const source = this.accountsByNumber.get(from);
    const destination = this.accountsByNumber.get(to);
    if (!source) return 'UNKNOWN_SOURCE_ACCOUNT';
    if (!destination) return 'UNKNOWN_DESTINATION_ACCOUNT';
    if (source === destination) return 'SAME_ACCOUNT';
    if (amount.isZero()) return 'NON_POSITIVE_AMOUNT';
    if (!source.canDebit(amount)) return 'INSUFFICIENT_FUNDS';
    if (!destination.canCredit(amount)) return 'BALANCE_LIMIT_EXCEEDED';

    source.debit(amount);
    destination.credit(amount);
    return undefined;
  }

  private open(account: Account): void {
    if (this.accountsByNumber.has(account.accountNumber)) {
      throw new DuplicateAccountError(account.accountNumber);
    }
    this.accountsByNumber.set(account.accountNumber, account);
  }
}
