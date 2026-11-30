import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

/** One of the example files that came with the challenge. */
const exampleFile = (name: string) =>
  readFileSync(join(import.meta.dirname, '..', name));

describe('Banking API (e2e)', () => {
  const balancesFile = exampleFile('mable_account_balances.csv');
  const transfersFile = exampleFile('mable_transactions.csv');
  const company = '/companies/alpha-sales';
  const balancesUrl = `${company}/accounts/balances`;
  const transfersUrl = `${company}/transfers`;

  let app: NestExpressApplication;
  let reports: string;

  beforeEach(async () => {
    reports = await mkdtemp(join(tmpdir(), 'reports-'));
    vi.stubEnv('ERROR_REPORT_DIR', reports);
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
    await rm(reports, { recursive: true, force: true });
  });

  const upload = (url: string, content: Buffer | string, field = 'file') =>
    request(app.getHttpServer())
      .post(url)
      .attach(field, Buffer.from(content), 'upload.csv');

  it("calculates the final balances of the example day's transfers", async () => {
    await upload(balancesUrl, balancesFile).expect(201);

    const { body } = await upload(transfersUrl, transfersFile).expect(200);

    expect(body.summary).toEqual({ total: 4, applied: 4, rejected: 0 });
    expect(body.errorReport).toBeUndefined();
    expect(body.accounts).toEqual([
      { accountNumber: '1111234522226789', balance: '4820.50' },
      { accountNumber: '1111234522221234', balance: '9974.40' },
      { accountNumber: '2222123433331212', balance: '1550.00' },
      { accountNumber: '1212343433335665', balance: '1725.60' },
      { accountNumber: '3212343433335755', balance: '48679.50' },
    ]);
    await request(app.getHttpServer())
      .get(`${company}/accounts`)
      .expect(200, body.accounts);
  });

  it('answers 409 to the same transfers file sent again', async () => {
    await upload(balancesUrl, balancesFile).expect(201);
    await upload(transfersUrl, transfersFile).expect(200);

    const { body } = await upload(transfersUrl, transfersFile).expect(409);

    expect(body.message).toBe('This file was already processed');
  });

  it('skips a bad row and writes it to a text file', async () => {
    const file = `oops\n${balancesFile.toString()}`;

    const { body } = await upload(balancesUrl, file).expect(201);

    expect(body.summary).toEqual({ total: 6, loaded: 5, rejected: 1 });
    await expect(readFile(body.errorReport, 'utf8')).resolves.toContain(
      'Line 1: INVALID_ROW (Expected 2 fields, got 1) | oops',
    );
  });

  it('keeps one company apart from another', async () => {
    await upload(balancesUrl, balancesFile).expect(201);

    await upload('/companies/globex/transfers', transfersFile).expect(409);
    await request(app.getHttpServer())
      .get('/companies/globex/accounts')
      .expect(200, []);
  });

  it('answers 400 to a company ID that is not valid', async () => {
    await upload(
      '/companies/Alpha_Sales/accounts/balances',
      balancesFile,
    ).expect(400);
  });

  it('answers 409 to transfers sent before any balances', async () => {
    await upload(transfersUrl, transfersFile).expect(409);
  });

  it('answers 400 to a balances file without a valid row', async () => {
    const { body } = await upload(balancesUrl, 'oops').expect(400);

    expect(body.message).toMatch(/^The file has no valid account rows/);
  });

  it.each([balancesUrl, transfersUrl])(
    'answers 400 to %s without a file',
    async (url) => {
      await request(app.getHttpServer()).post(url).expect(400);
    },
  );

  it('answers 400 to a file in an unexpected field', async () => {
    await upload(balancesUrl, balancesFile, 'other').expect(400);
  });

  it('answers 413 to a file over 1 MB', async () => {
    const tooBig = Buffer.alloc(1024 * 1024 + 1, 'a');

    await upload(balancesUrl, tooBig).expect(413);
  });

  it('serves the test page', async () => {
    await request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Content-Type', /html/);
  });
});
