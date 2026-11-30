import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  AccountView,
  TransferReport,
  TransferResult,
} from './banking-report.interface.js';
import { CsvError, CsvParser, TransferRow } from './csv.parser.js';
import { Account } from './domain/account.js';
import { Bank, DuplicateAccountError } from './domain/bank.js';

/** Holds the company's bank in memory and runs the CSV files against it. */
@Injectable()
export class BankingService {
  private bank?: Bank;

  constructor(private readonly parser: CsvParser) {}

  /** Replaces all accounts. A rejected file leaves the current ones alone. */
  loadBalances(csv: string): AccountView[] {
    this.bank = asBadRequest(() => new Bank(this.parser.parseBalances(csv)));
    return this.listAccounts();
  }

  listAccounts(): AccountView[] {
    return this.bank?.accounts.map(toAccountView) ?? [];
  }

  processTransfers(csv: string): TransferReport {
    const bank = this.requireBank();
    const rows = asBadRequest(() => this.parser.parseTransfers(csv));
    const results = rows.map((row) => applyRow(bank, row));
    return {
      summary: summarize(results),
      results,
      accounts: this.listAccounts(),
    };
  }

  private requireBank(): Bank {
    if (!this.bank) {
      throw new ConflictException('Load the account balances first');
    }
    return this.bank;
  }
}

/** Turns the errors that a bad file causes into an HTTP 400. */
function asBadRequest<T>(read: () => T): T {
  try {
    return read();
  } catch (error) {
    if (error instanceof CsvError || error instanceof DuplicateAccountError) {
      throw new BadRequestException(error.message);
    }
    throw error;
  }
}

function applyRow(bank: Bank, row: TransferRow): TransferResult {
  if ('error' in row) {
    const { line, error } = row;
    return { line, status: 'rejected', reason: 'INVALID_ROW', detail: error };
  }
  const { from, to, amount } = row.transfer;
  const reason = bank.execute(row.transfer);
  return {
    line: row.line,
    status: reason ? 'rejected' : 'applied',
    from,
    to,
    amount: amount.toString(),
    reason,
  };
}

function summarize(results: TransferResult[]): TransferReport['summary'] {
  const applied = results.filter(({ status }) => status === 'applied').length;
  return {
    total: results.length,
    applied,
    rejected: results.length - applied,
  };
}

function toAccountView({ accountNumber, balance }: Account): AccountView {
  return { accountNumber, balance: balance.toString() };
}
