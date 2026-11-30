import { RejectionReason } from './domain/bank.js';

export interface AccountView {
  accountNumber: string;
  /** Decimal string, for example "4820.50". */
  balance: string;
}

export interface TransferResult {
  line: number;
  status: 'applied' | 'rejected';
  /** Absent when the line could not be read. */
  from?: string;
  to?: string;
  amount?: string;
  /** Present when the transfer was rejected. */
  reason?: RejectionReason | 'INVALID_ROW';
  detail?: string;
}

export interface TransferReport {
  summary: { total: number; applied: number; rejected: number };
  results: TransferResult[];
  accounts: AccountView[];
}
