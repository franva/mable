import { readFileSync } from 'node:fs';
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

  let app: NestExpressApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const upload = (url: string, content: Buffer | string, field = 'file') =>
    request(app.getHttpServer())
      .post(url)
      .attach(field, Buffer.from(content), 'upload.csv');

  it("calculates the final balances of the example day's transfers", async () => {
    await upload('/accounts/balances', balancesFile).expect(201);

    const { body } = await upload('/transfers', transfersFile).expect(200);

    expect(body.summary).toEqual({ total: 4, applied: 4, rejected: 0 });
    expect(body.accounts).toEqual([
      { accountNumber: '1111234522226789', balance: '4820.50' },
      { accountNumber: '1111234522221234', balance: '9974.40' },
      { accountNumber: '2222123433331212', balance: '1550.00' },
      { accountNumber: '1212343433335665', balance: '1725.60' },
      { accountNumber: '3212343433335755', balance: '48679.50' },
    ]);
    await request(app.getHttpServer())
      .get('/accounts')
      .expect(200, body.accounts);
  });

  it('answers 409 to transfers sent before any balances', async () => {
    await upload('/transfers', transfersFile).expect(409);
  });

  it('answers 400 and names the line of a bad balances file', async () => {
    const { body } = await upload('/accounts/balances', 'oops').expect(400);

    expect(body.message).toBe('Line 1: Expected 2 fields, got 1');
  });

  it.each(['/accounts/balances', '/transfers'])(
    'answers 400 to %s without a file',
    async (url) => {
      await request(app.getHttpServer()).post(url).expect(400);
    },
  );

  it('answers 400 to a file in an unexpected field', async () => {
    await upload('/accounts/balances', balancesFile, 'other').expect(400);
  });

  it('answers 413 to a file over 1 MB', async () => {
    const tooBig = Buffer.alloc(1024 * 1024 + 1, 'a');

    await upload('/accounts/balances', tooBig).expect(413);
  });

  it('serves the test page', async () => {
    await request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Content-Type', /html/);
  });
});
