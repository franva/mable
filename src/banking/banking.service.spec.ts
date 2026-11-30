import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BankingService } from './banking.service.js';
import { CsvParser } from './csv.parser.js';

describe('BankingService', () => {
  const ALICE = '1111111111111111';
  const BOB = '2222222222222222';
  const BALANCES = `${ALICE},100.00\n${BOB},50.00\n`;

  let service: BankingService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [BankingService, CsvParser],
    }).compile();
    service = moduleRef.get(BankingService);
  });

  it('has no accounts before balances are loaded', () => {
    expect(service.listAccounts()).toEqual([]);
  });

  it('lists the loaded accounts', () => {
    service.loadBalances(BALANCES);

    expect(service.listAccounts()).toEqual([
      { accountNumber: ALICE, balance: '100.00' },
      { accountNumber: BOB, balance: '50.00' },
    ]);
  });

  it('replaces all accounts when new balances are loaded', () => {
    service.loadBalances(BALANCES);

    service.loadBalances(`${BOB},1.00`);

    expect(service.listAccounts()).toEqual([
      { accountNumber: BOB, balance: '1.00' },
    ]);
  });

  it.each([
    ['a bad line', `${ALICE},oops`],
    ['a duplicate account', `${ALICE},1.00\n${ALICE},2.00`],
  ])('keeps the current accounts when a file has %s', (_, badFile) => {
    service.loadBalances(BALANCES);
    const before = service.listAccounts();

    expect(() => service.loadBalances(badFile)).toThrow(BadRequestException);
    expect(service.listAccounts()).toEqual(before);
  });

  it('refuses transfers before balances are loaded', () => {
    expect(() => service.processTransfers(`${ALICE},${BOB},1.00`)).toThrow(
      ConflictException,
    );
  });

  it('refuses an empty transfer file', () => {
    service.loadBalances(BALANCES);

    expect(() => service.processTransfers('')).toThrow(BadRequestException);
  });

  it('reports every line and applies only the valid ones', () => {
    service.loadBalances(BALANCES);

    const report = service.processTransfers(
      [
        `${ALICE},${BOB},60.00`,
        `${ALICE},${BOB},60.00`,
        'not a transfer',
        `${BOB},${ALICE},10.00`,
      ].join('\n'),
    );

    expect(report.summary).toEqual({ total: 4, applied: 2, rejected: 2 });
    expect(report.results).toMatchObject([
      { line: 1, status: 'applied', amount: '60.00' },
      { line: 2, status: 'rejected', reason: 'INSUFFICIENT_FUNDS' },
      { line: 3, status: 'rejected', reason: 'INVALID_ROW' },
      { line: 4, status: 'applied', amount: '10.00' },
    ]);
    expect(report.accounts).toEqual([
      { accountNumber: ALICE, balance: '50.00' },
      { accountNumber: BOB, balance: '100.00' },
    ]);
  });

  it('keeps balances between transfer files', () => {
    service.loadBalances(BALANCES);

    service.processTransfers(`${ALICE},${BOB},10.00`);
    service.processTransfers(`${ALICE},${BOB},10.00`);

    expect(service.listAccounts()[0].balance).toBe('80.00');
  });
});
