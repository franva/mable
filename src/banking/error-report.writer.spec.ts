import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '@nestjs/common';
import { ErrorReportWriter } from './error-report.writer.js';

describe('ErrorReportWriter', () => {
  const writer = new ErrorReportWriter();
  const rows = [
    { line: 2, text: 'oops', reason: 'INVALID_ROW' as const, detail: 'Bad' },
    { line: 5, text: 'a,b,1.00', reason: 'INSUFFICIENT_FUNDS' as const },
  ];

  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'reports-'));
    vi.stubEnv('ERROR_REPORT_DIR', directory);
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await rm(directory, { recursive: true, force: true });
  });

  it('records the file name and each failed row', async () => {
    const path = await writer.write('alpha-sales', 'day1.csv', rows);

    const report = await readFile(path!, 'utf8');
    expect(report).toContain('File: day1.csv');
    expect(report).toContain('Company: alpha-sales');
    expect(report).toContain('Line 2: INVALID_ROW (Bad) | oops');
    expect(report).toContain('Line 5: INSUFFICIENT_FUNDS | a,b,1.00');
  });

  it('writes one new file for each upload', async () => {
    await writer.write('alpha-sales', 'day1.csv', rows);
    await writer.write('alpha-sales', 'day1.csv', rows);

    await expect(readdir(directory)).resolves.toHaveLength(2);
  });

  it('writes nothing when no row failed', async () => {
    const path = await writer.write('alpha-sales', 'day1.csv', []);

    expect(path).toBeUndefined();
    await expect(readdir(directory)).resolves.toEqual([]);
  });

  it.each([
    ['company ID', ' ', 'day1.csv'],
    ['file name', 'alpha-sales', ''],
  ])('writes nothing when the %s is blank', async (_, companyId, fileName) => {
    const path = await writer.write(companyId, fileName, rows);

    expect(path).toBeUndefined();
    await expect(readdir(directory)).resolves.toEqual([]);
  });

  it('returns no path when the file cannot be written', async () => {
    const notADirectory = join(directory, 'file');
    await writeFile(notADirectory, '');
    vi.stubEnv('ERROR_REPORT_DIR', notADirectory);
    const log = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});

    const path = await writer.write('alpha-sales', 'day1.csv', rows);

    expect(path).toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
  });
});
