import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { RejectedRow } from './banking-report.interface.js';

const DEFAULT_DIRECTORY = 'reports';

/** Writes a text file that lists the rows of one upload which failed. */
@Injectable()
export class ErrorReportWriter {
  private readonly logger = new Logger(ErrorReportWriter.name);

  /**
   * Returns the path of the report. Returns undefined when no row failed, when
   * the company ID or the file name is blank, or when the write fails. A disk
   * problem must not turn an upload that changed balances into an error.
   */
  async write(
    companyId: string,
    fileName: string,
    rows: readonly RejectedRow[],
  ): Promise<string | undefined> {
    if (
      rows.length === 0 ||
      companyId?.trim().length === 0 ||
      fileName?.trim().length === 0
    )
      return undefined;

    const directory = process.env.ERROR_REPORT_DIR ?? DEFAULT_DIRECTORY;
    const createdAt = new Date().toISOString();
    // The name uses no text from the client except the validated company ID.
    const stamp = createdAt.replace(/[:.]/g, '-');
    const suffix = randomUUID().slice(0, 8);
    const path = join(directory, `${companyId}-${stamp}-${suffix}.txt`);
    const content = [
      `File: ${fileName.replace(/[\r\n]+/g, ' ')}`,
      `Company: ${companyId}`,
      `Created: ${createdAt}`,
      `Failed rows: ${rows.length}`,
      '',
      ...rows.map(describe),
      '',
    ].join('\n');

    try {
      await mkdir(directory, { recursive: true });
      await writeFile(path, content, 'utf8');
      return path;
    } catch (error) {
      this.logger.error(`Cannot write ${path}: ${String(error)}`);
      return undefined;
    }
  }
}

function describe({ line, text, reason, detail }: RejectedRow): string {
  const why = detail ? `${reason} (${detail})` : reason;
  return `Line ${line}: ${why} | ${text}`;
}
