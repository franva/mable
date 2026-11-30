import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  ParseFilePipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type {
  AccountView,
  TransferReport,
} from './banking-report.interface.js';
import { BankingService } from './banking.service.js';

const MAX_FILE_BYTES = 1024 * 1024;

/** Accepts one CSV file in the multipart field "file". */
const CsvUpload = () =>
  UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_BYTES, files: 1 },
    }),
  );

@Controller()
export class BankingController {
  constructor(private readonly banking: BankingService) {}

  @Post('accounts/balances')
  @CsvUpload()
  loadBalances(
    @UploadedFile(new ParseFilePipe()) file: Express.Multer.File,
  ): AccountView[] {
    return this.banking.loadBalances(file.buffer.toString('utf8'));
  }

  @Get('accounts')
  listAccounts(): AccountView[] {
    return this.banking.listAccounts();
  }

  @Post('transfers')
  @HttpCode(HttpStatus.OK)
  @CsvUpload()
  processTransfers(
    @UploadedFile(new ParseFilePipe()) file: Express.Multer.File,
  ): TransferReport {
    return this.banking.processTransfers(file.buffer.toString('utf8'));
  }
}
