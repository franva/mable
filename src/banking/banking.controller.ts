import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseFilePipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type {
  AccountView,
  BalancesReport,
  CsvFile,
  TransferReport,
} from './banking-report.interface.js';
import { BankingService } from './banking.service.js';
import { CompanyIdPipe } from './company-id.pipe.js';

const MAX_FILE_BYTES = 1024 * 1024;

/** Accepts one CSV file in the multipart field "file". */
const CsvUpload = () =>
  UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_BYTES, files: 1 },
    }),
  );

@Controller('companies/:companyId')
export class BankingController {
  constructor(private readonly banking: BankingService) {}

  @Post('accounts/balances')
  @CsvUpload()
  loadBalances(
    @Param('companyId', CompanyIdPipe) companyId: string,
    @UploadedFile(new ParseFilePipe()) file: Express.Multer.File,
  ): Promise<BalancesReport> {
    return this.banking.loadBalances(companyId, toCsvFile(file));
  }

  @Get('accounts')
  listAccounts(
    @Param('companyId', CompanyIdPipe) companyId: string,
  ): AccountView[] {
    return this.banking.listAccounts(companyId);
  }

  @Post('transfers')
  @HttpCode(HttpStatus.OK)
  @CsvUpload()
  processTransfers(
    @Param('companyId', CompanyIdPipe) companyId: string,
    @UploadedFile(new ParseFilePipe()) file: Express.Multer.File,
  ): Promise<TransferReport> {
    return this.banking.processTransfers(companyId, toCsvFile(file));
  }
}

function toCsvFile({ originalname, buffer }: Express.Multer.File): CsvFile {
  return { name: originalname, content: buffer.toString('utf8') };
}
