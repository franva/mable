import { Injectable } from '@nestjs/common';
import { Account, isAccountNumber } from './domain/account.js';
import { Money } from './domain/money.js';
import { Transfer } from './domain/transfer.js';

/** A CSV line that was understood, or the reason why it was not. */
export type TransferRow =
  { line: number; transfer: Transfer } | { line: number; error: string };

interface CsvRow {
  line: number;
  fields: string[];
}

export class CsvError extends Error {}

/**
 * Reads the two header-less CSV formats of the bank. Quoted fields are not
 * supported because neither format needs them.
 */
@Injectable()
export class CsvParser {
  /** All or nothing: one bad line makes the whole file unusable. */
  parseBalances(csv: string): Account[] {
    return this.readRows(csv).map((row) => {
      try {
        return this.toAccount(row.fields);
      } catch (error) {
        throw new CsvError(`Line ${row.line}: ${messageOf(error)}`);
      }
    });
  }

  /** Line by line: a bad line is reported and the others are still read. */
  parseTransfers(csv: string): TransferRow[] {
    return this.readRows(csv).map(({ line, fields }) => {
      try {
        return { line, transfer: this.toTransfer(fields) };
      } catch (error) {
        return { line, error: messageOf(error) };
      }
    });
  }

  private readRows(csv: string): CsvRow[] {
    const rows = csv
      .replace(/^﻿/, '')
      .split(/\r?\n/)
      .map((text, index) => ({ line: index + 1, text: text.trim() }))
      .filter(({ text }) => text !== '')
      .map(({ line, text }) => ({
        line,
        fields: text.split(',').map((field) => field.trim()),
      }));
    if (rows.length === 0) {
      throw new CsvError('The file has no rows');
    }
    return rows;
  }

  private toAccount(fields: string[]): Account {
    this.requireFieldCount(fields, 2);
    const [accountNumber, balance] = fields;
    return new Account(accountNumber, Money.parse(balance));
  }

  private toTransfer(fields: string[]): Transfer {
    this.requireFieldCount(fields, 3);
    const [from, to, amount] = fields;
    this.requireAccountNumber(from);
    this.requireAccountNumber(to);
    return new Transfer(from, to, Money.parse(amount));
  }

  private requireFieldCount(fields: string[], expected: number): void {
    if (fields.length !== expected) {
      throw new CsvError(`Expected ${expected} fields, got ${fields.length}`);
    }
  }

  private requireAccountNumber(text: string): void {
    if (!isAccountNumber(text)) {
      throw new CsvError(`Invalid account number: "${text}"`);
    }
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
