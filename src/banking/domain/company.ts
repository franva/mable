import { Account } from './account.js';
import { Transfer } from './transfer.js';

/** Why a transfer cannot be applied. */
export type TransferRejection =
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

/**
 * A company that uses the bank: its accounts, the rules for moving money
 * between them, and the files that it processed.
 */
export class Company {
  private accountsByNumber = new Map<string, Account>();
  private readonly processedFiles = new Set<string>();

  constructor(readonly id: string) {}

  get accounts(): Account[] {
    return [...this.accountsByNumber.values()];
  }

  /** Replaces all accounts. Changes nothing if two have the same number. */
  replaceAccounts(accounts: readonly Account[]): void {
    const replacement = new Map<string, Account>();
    for (const account of accounts) {
      if (replacement.has(account.accountNumber)) {
        throw new DuplicateAccountError(account.accountNumber);
      }
      replacement.set(account.accountNumber, account);
    }
    this.accountsByNumber = replacement;
  }

  /**
   * Applies a transfer completely or not at all.
   * Returns why it was rejected, or undefined when it was applied.
   *
   * With a database, the two changes must be in one transaction.
   */
  execute({ from, to, amount }: Transfer): TransferRejection | undefined {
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

  hasProcessed(fileHash: string): boolean {
    return this.processedFiles.has(fileHash);
  }

  recordProcessed(fileHash: string): void {
    this.processedFiles.add(fileHash);
  }
}
