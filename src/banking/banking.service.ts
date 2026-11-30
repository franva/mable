import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  AccountView,
  BalancesReport,
  CsvFile,
  RejectedRow,
  TransferReport,
  TransferResult,
} from './banking-report.interface.js';
import { CompanyRepository } from './company.repository.js';
import { CsvError, CsvParser, ParsedRow } from './csv.parser.js';
import { Account } from './domain/account.js';
import { Company } from './domain/company.js';
import { Transfer } from './domain/transfer.js';
import { ErrorReportWriter } from './error-report.writer.js';

/**
 * Runs the CSV files against a company. It holds no data of its own: the
 * repository stores the companies.
 *
 * Each upload checks for a duplicate file, changes the company and records the
 * hash before its first `await`. Thus two uploads of one file cannot both pass.
 */
@Injectable()
export class BankingService {
  constructor(
    private readonly companies: CompanyRepository,
    private readonly parser: CsvParser,
    private readonly errorReports: ErrorReportWriter,
  ) {}

  /**
   * Replaces all accounts of the company with the valid rows of the file.
   * A file without a valid row changes nothing.
   */
  async loadBalances(
    companyId: string,
    file: CsvFile,
  ): Promise<BalancesReport> {
    const company = this.companies.find(companyId) ?? new Company(companyId);
    const hash = hashOf(file.content);
    rejectDuplicate(company, hash);

    const rows = asBadRequest(() => this.parser.parseBalances(file.content));
    const { accounts, rejected } = selectAccounts(rows);
    if (accounts.length === 0) {
      const errorReport = await this.errorReports.write(
        companyId,
        file.name,
        rejected,
      );
      throw new BadRequestException(noValidAccounts(errorReport));
    }

    company.replaceAccounts(accounts);
    company.recordProcessed(hash);
    this.companies.save(company);
    // Copy the balances now: a later request can change them during the write.
    const views = company.accounts.map(toAccountView);

    const errorReport = await this.errorReports.write(
      companyId,
      file.name,
      rejected,
    );
    return {
      summary: {
        total: rows.length,
        loaded: views.length,
        rejected: rejected.length,
      },
      rejected,
      accounts: views,
      errorReport,
    };
  }

  listAccounts(companyId: string): AccountView[] {
    return this.companies.find(companyId)?.accounts.map(toAccountView) ?? [];
  }

  async processTransfers(
    companyId: string,
    file: CsvFile,
  ): Promise<TransferReport> {
    const company = this.requireCompany(companyId);
    const hash = hashOf(file.content);
    rejectDuplicate(company, hash);

    const rows = asBadRequest(() => this.parser.parseTransfers(file.content));
    const results = rows.map((row) => applyRow(company, row));
    const summary = summarize(results);
    // A file that applied nothing is safe to send again, so do not record it.
    if (summary.applied > 0) {
      company.recordProcessed(hash);
      this.companies.save(company);
    }
    const accounts = company.accounts.map(toAccountView);

    const errorReport = await this.errorReports.write(
      companyId,
      file.name,
      results.filter(isRejected),
    );
    return { summary, results, accounts, errorReport };
  }

  private requireCompany(companyId: string): Company {
    const company = this.companies.find(companyId);
    if (!company) {
      throw new ConflictException('Load the account balances first');
    }
    return company;
  }
}

/** "Same file" means the same content. The file name is not important. */
function hashOf(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

function rejectDuplicate(company: Company, hash: string): void {
  if (company.hasProcessed(hash)) {
    throw new ConflictException('This file was already processed');
  }
}

/** Turns the errors that a bad file causes into an HTTP 400. */
function asBadRequest<T>(read: () => T): T {
  try {
    return read();
  } catch (error) {
    if (error instanceof CsvError) {
      throw new BadRequestException(error.message);
    }
    throw error;
  }
}

/** Takes one account from each good row. The first of two equal numbers wins. */
function selectAccounts(rows: ParsedRow<Account>[]) {
  const accounts = new Map<string, Account>();
  const rejected: RejectedRow[] = [];
  for (const row of rows) {
    const { line, text } = row;
    if ('error' in row) {
      rejected.push({ line, text, reason: 'INVALID_ROW', detail: row.error });
    } else if (accounts.has(row.value.accountNumber)) {
      rejected.push({ line, text, reason: 'DUPLICATE_ACCOUNT' });
    } else {
      accounts.set(row.value.accountNumber, row.value);
    }
  }
  return { accounts: [...accounts.values()], rejected };
}

function noValidAccounts(errorReport: string | undefined): string {
  const message = 'The file has no valid account rows';
  return errorReport ? `${message}. See ${errorReport}` : message;
}

function applyRow(company: Company, row: ParsedRow<Transfer>): TransferResult {
  const { line, text } = row;
  if ('error' in row) {
    return {
      line,
      text,
      status: 'rejected',
      reason: 'INVALID_ROW',
      detail: row.error,
    };
  }
  const { from, to, amount } = row.value;
  const reason = company.execute(row.value);
  return {
    line,
    text,
    status: reason ? 'rejected' : 'applied',
    from,
    to,
    amount: amount.toString(),
    reason,
  };
}

function isRejected(
  result: TransferResult,
): result is TransferResult & RejectedRow {
  return result.status === 'rejected';
}

function summarize(results: TransferResult[]): TransferReport['summary'] {
  const rejected = results.filter(isRejected).length;
  return {
    total: results.length,
    applied: results.length - rejected,
    rejected,
  };
}

function toAccountView({ accountNumber, balance }: Account): AccountView {
  return { accountNumber, balance: balance.toString() };
}
