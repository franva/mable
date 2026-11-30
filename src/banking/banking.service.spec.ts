import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { BankingService } from './banking.service.js';
import { CompanyRepository } from './company.repository.js';
import { CsvParser } from './csv.parser.js';
import { ErrorReportWriter } from './error-report.writer.js';

describe('BankingService', () => {
  const ACME = 'acme';
  const GLOBEX = 'globex';
  const ALICE = '1111111111111111';
  const BOB = '2222222222222222';
  const BALANCES = `${ALICE},100.00\n${BOB},50.00\n`;
  const REPORT_PATH = 'reports/report.txt';

  const csv = (content: string, name = 'upload.csv') => ({ name, content });
  const errorReports = { write: vi.fn() };

  let service: BankingService;

  beforeEach(async () => {
    errorReports.write.mockReset();
    errorReports.write.mockImplementation((_, __, rows: unknown[]) =>
      Promise.resolve(rows.length > 0 ? REPORT_PATH : undefined),
    );
    const moduleRef = await Test.createTestingModule({
      providers: [
        BankingService,
        CompanyRepository,
        CsvParser,
        { provide: ErrorReportWriter, useValue: errorReports },
      ],
    }).compile();
    service = moduleRef.get(BankingService);
  });

  const load = (content = BALANCES, companyId = ACME) =>
    service.loadBalances(companyId, csv(content, 'balances.csv'));

  const send = (content: string, companyId = ACME) =>
    service.processTransfers(companyId, csv(content, 'transfers.csv'));

  const balancesOf = (companyId = ACME) =>
    service.listAccounts(companyId).map(({ balance }) => balance);

  describe('balances', () => {
    it('has no accounts before balances are loaded', () => {
      expect(service.listAccounts(ACME)).toEqual([]);
    });

    it('lists the loaded accounts', async () => {
      const report = await load();

      expect(report.summary).toEqual({ total: 2, loaded: 2, rejected: 0 });
      expect(report.errorReport).toBeUndefined();
      expect(service.listAccounts(ACME)).toEqual([
        { accountNumber: ALICE, balance: '100.00' },
        { accountNumber: BOB, balance: '50.00' },
      ]);
    });

    it('replaces all accounts when new balances are loaded', async () => {
      await load();

      await load(`${BOB},1.00`);

      expect(service.listAccounts(ACME)).toEqual([
        { accountNumber: BOB, balance: '1.00' },
      ]);
    });

    it('skips bad and duplicate rows and records them', async () => {
      const report = await load(
        `${ALICE},1.00\noops\n${ALICE},2.00\n${BOB},3.00`,
      );

      expect(report.summary).toEqual({ total: 4, loaded: 2, rejected: 2 });
      expect(report.rejected).toMatchObject([
        { line: 2, text: 'oops', reason: 'INVALID_ROW' },
        { line: 3, reason: 'DUPLICATE_ACCOUNT' },
      ]);
      expect(balancesOf()).toEqual(['1.00', '3.00']);
      expect(errorReports.write).toHaveBeenCalledWith(
        ACME,
        'balances.csv',
        report.rejected,
      );
      expect(report.errorReport).toBe(REPORT_PATH);
    });

    it('keeps the current accounts when no row is valid', async () => {
      await load();

      await expect(load('oops')).rejects.toThrow(
        new BadRequestException(
          `The file has no valid account rows. See ${REPORT_PATH}`,
        ),
      );
      expect(balancesOf()).toEqual(['100.00', '50.00']);
    });

    it('refuses an empty file', async () => {
      await expect(load('')).rejects.toThrow(BadRequestException);
    });

    it('does not create a company from a file without a valid row', async () => {
      await expect(load('oops')).rejects.toThrow(BadRequestException);

      await expect(send(`${ALICE},${BOB},1.00`)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('transfers', () => {
    it('refuses transfers before balances are loaded', async () => {
      await expect(send(`${ALICE},${BOB},1.00`)).rejects.toThrow(
        ConflictException,
      );
    });

    it('refuses an empty file', async () => {
      await load();

      await expect(send('')).rejects.toThrow(BadRequestException);
    });

    it('reports every line and applies only the valid ones', async () => {
      await load();

      const report = await send(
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
      expect(balancesOf()).toEqual(['50.00', '100.00']);
      expect(errorReports.write).toHaveBeenLastCalledWith(
        ACME,
        'transfers.csv',
        [report.results[1], report.results[2]],
      );
      expect(report.errorReport).toBe(REPORT_PATH);
    });

    it('keeps balances between transfer files', async () => {
      await load();

      await send(`${ALICE},${BOB},10.00`);
      await send(`${ALICE},${BOB},20.00`);

      expect(balancesOf()[0]).toBe('70.00');
    });
  });

  describe('companies', () => {
    it('keeps the accounts of each company apart', async () => {
      await load(`${ALICE},100.00\n${BOB},50.00`, ACME);
      await load(`${ALICE},7.00\n${BOB},0.00`, GLOBEX);

      await send(`${ALICE},${BOB},5.00`, GLOBEX);

      expect(balancesOf(ACME)).toEqual(['100.00', '50.00']);
      expect(balancesOf(GLOBEX)).toEqual(['2.00', '5.00']);
    });

    it('cannot move money to the account of another company', async () => {
      await load(`${ALICE},100.00`, ACME);
      await load(`${BOB},50.00`, GLOBEX);

      const report = await send(`${ALICE},${BOB},1.00`, ACME);

      expect(report.results[0].reason).toBe('UNKNOWN_DESTINATION_ACCOUNT');
    });
  });

  describe('duplicate files', () => {
    const TRANSFERS = `${ALICE},${BOB},10.00`;

    it('applies the same transfers file only once', async () => {
      await load();
      await send(TRANSFERS);

      await expect(send(TRANSFERS)).rejects.toThrow(ConflictException);
      expect(balancesOf()).toEqual(['90.00', '60.00']);
    });

    it('applies it only once when two uploads arrive together', async () => {
      await load();

      const outcomes = await Promise.allSettled([
        send(TRANSFERS),
        send(TRANSFERS),
      ]);

      expect(outcomes.map(({ status }) => status)).toEqual([
        'fulfilled',
        'rejected',
      ]);
      expect(balancesOf()).toEqual(['90.00', '60.00']);
    });

    it('does not load the same balances file again', async () => {
      await load();
      await send(TRANSFERS);

      await expect(load()).rejects.toThrow(ConflictException);
      expect(balancesOf()).toEqual(['90.00', '60.00']);
    });

    it('still knows old transfer files after new balances', async () => {
      await load();
      await send(TRANSFERS);

      await load(`${ALICE},500.00\n${BOB},0.00`);

      await expect(send(TRANSFERS)).rejects.toThrow(ConflictException);
    });

    it('accepts a file again when it changed nothing before', async () => {
      await load(`${ALICE},5.00\n${BOB},0.00`);
      await send(TRANSFERS);
      await load(`${ALICE},100.00\n${BOB},0.00`);

      const report = await send(TRANSFERS);

      expect(report.summary.applied).toBe(1);
    });

    it('lets each company send a file with the same content', async () => {
      await load(BALANCES, ACME);
      await load(BALANCES, GLOBEX);
      await send(TRANSFERS, ACME);

      const report = await send(TRANSFERS, GLOBEX);

      expect(report.summary.applied).toBe(1);
    });
  });
});
