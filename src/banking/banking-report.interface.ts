import { TransferRejection } from './domain/company.js';

/** An uploaded file: its name and its text. */
export interface CsvFile {
  name: string;
  content: string;
}

export interface AccountView {
  accountNumber: string;
  /** Decimal string, for example "4820.50". */
  balance: string;
}

/** Why a row of either file failed. */
export type RowRejection =
  TransferRejection | 'INVALID_ROW' | 'DUPLICATE_ACCOUNT';

/** A row of a file that the service skipped, and why. */
export interface RejectedRow {
  line: number;
  /** The row as it is in the file. */
  text: string;
  reason: RowRejection;
  detail?: string;
}

export interface BalancesReport {
  summary: { total: number; loaded: number; rejected: number };
  rejected: RejectedRow[];
  accounts: AccountView[];
  /** Path of the text file that lists the rejected rows. */
  errorReport?: string;
}

export interface TransferResult {
  line: number;
  text: string;
  status: 'applied' | 'rejected';
  /** Absent when the line could not be read. */
  from?: string;
  to?: string;
  amount?: string;
  /** Present when the transfer was rejected. */
  reason?: RowRejection;
  detail?: string;
}

export interface TransferReport {
  summary: { total: number; applied: number; rejected: number };
  results: TransferResult[];
  accounts: AccountView[];
  /** Path of the text file that lists the rejected rows. */
  errorReport?: string;
}
