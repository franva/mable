import { Module } from '@nestjs/common';
import { BankingController } from './banking.controller.js';
import { BankingService } from './banking.service.js';
import { CsvParser } from './csv.parser.js';
import { ErrorReportWriter } from './error-report.writer.js';
import { CompanyRepository } from './company.repository.js';

@Module({
  controllers: [BankingController],
  providers: [BankingService, CsvParser, ErrorReportWriter, CompanyRepository],
})
export class BankingModule {}
