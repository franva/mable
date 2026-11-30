import { Module } from '@nestjs/common';
import { BankingController } from './banking.controller.js';
import { BankingService } from './banking.service.js';
import { CsvParser } from './csv.parser.js';

@Module({
  controllers: [BankingController],
  providers: [BankingService, CsvParser],
})
export class BankingModule {}
