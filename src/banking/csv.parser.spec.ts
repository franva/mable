import { CsvParser } from './csv.parser.js';
import { Account } from './domain/account.js';
import { Money } from './domain/money.js';
import { Transfer } from './domain/transfer.js';

describe('CsvParser', () => {
  const parser = new CsvParser();
  const ALICE = '1111111111111111';
  const BOB = '2222222222222222';

  describe('parseBalances', () => {
    it('reads one account per line', () => {
      const rows = parser.parseBalances(`${ALICE},5000.00\n`);

      expect(rows).toEqual([
        {
          line: 1,
          text: `${ALICE},5000.00`,
          value: new Account(ALICE, Money.parse('5000.00')),
        },
      ]);
    });

    it('accepts a BOM, Windows line endings, spaces and blank lines', () => {
      const csv = `﻿ ${ALICE} , 1.00 \r\n\r\n${BOB},2.00\r\n`;

      const rows = parser.parseBalances(csv);

      expect(rows).toHaveLength(2);
      expect(rows.every((row) => 'value' in row)).toBe(true);
    });

    it.each([
      ['a missing field', ALICE, 'Expected 2 fields, got 1'],
      ['an extra field', `${ALICE},1.00,x`, 'Expected 2 fields, got 3'],
      ['a short account number', '123,1.00', 'Invalid account number: "123"'],
      ['a negative balance', `${ALICE},-1.00`, 'Invalid amount: "-1.00"'],
    ])('reports %s and still reads the others', (_, badLine, reason) => {
      const csv = `${BOB},1.00\n${badLine}\n${ALICE},2.00`;

      const rows = parser.parseBalances(csv);

      expect(rows).toMatchObject([
        { line: 1, value: { accountNumber: BOB } },
        { line: 2, text: badLine, error: reason },
        { line: 3, value: { accountNumber: ALICE } },
      ]);
    });
  });

  describe('parseTransfers', () => {
    it('reads one transfer per line', () => {
      const rows = parser.parseTransfers(`${ALICE},${BOB},500.00\n`);

      expect(rows).toEqual([
        {
          line: 1,
          text: `${ALICE},${BOB},500.00`,
          value: new Transfer(ALICE, BOB, Money.parse('500.00')),
        },
      ]);
    });

    it('reports a bad line and still reads the others', () => {
      const csv = `${ALICE},${BOB},1.00\n\nbad,${BOB},1.00\n${BOB},${ALICE},2.00`;

      const rows = parser.parseTransfers(csv);

      expect(rows).toMatchObject([
        { line: 1, value: { from: ALICE } },
        { line: 3, error: 'Invalid account number: "bad"' },
        { line: 4, value: { from: BOB } },
      ]);
    });
  });

  it.each(['', '\n \n'])('rejects a file without rows', (csv) => {
    expect(() => parser.parseBalances(csv)).toThrow('The file has no rows');
    expect(() => parser.parseTransfers(csv)).toThrow('The file has no rows');
  });
});
