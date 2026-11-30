import { Injectable } from '@nestjs/common';
import { Account, isAccountNumber } from './domain/account.js';
import { Money } from './domain/money.js';
import { Transfer } from './domain/transfer.js';

/** A CSV line that was understood, or the reason why it was not. */
export type ParsedRow<T> = { line: number; text: string } & (
  { value: T } | { error: string }
);

export class CsvError extends Error {}

/**
 * Reads the two header-less CSV formats of the bank. Quoted fields are not
 * supported because neither format needs them. A bad line does not stop the
 * other lines. Only a file without rows is an error.
 */
@Injectable()
export class CsvParser {
  parseBalances(csv: string): ParsedRow<Account>[] {
    return this.parseRows(csv, (fields) => this.toAccount(fields));
  }

  parseTransfers(csv: string): ParsedRow<Transfer>[] {
    return this.parseRows(csv, (fields) => this.toTransfer(fields));
  }

  private parseRows<T>(
    csv: string,
    toValue: (fields: string[]) => T,
  ): ParsedRow<T>[] {
    return this.readLines(csv).map(({ line, text }) => {
      try {
        const fields = text.split(',').map((field) => field.trim());
        return { line, text, value: toValue(fields) };
      } catch (error) {
        return { line, text, error: messageOf(error) };
      }
    });
  }

  private readLines(csv: string): { line: number; text: string }[] {
    const lines = csv
      .replace(/^﻿/, '')
      .split(/\r?\n/)
      .map((text, index) => ({ line: index + 1, text: text.trim() }))
      .filter(({ text }) => text !== '');
    if (lines.length === 0) {
      throw new CsvError('The file has no rows');
    }
    return lines;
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
