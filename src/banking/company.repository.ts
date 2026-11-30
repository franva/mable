import { Injectable } from '@nestjs/common';
import { Company } from './domain/company.js';

/**
 * Stores the companies. This version keeps them in memory, so a restart removes
 * them. A database version changes this class.
 */
@Injectable()
export class CompanyRepository {
  private readonly companiesById = new Map<string, Company>();

  find(id: string): Company | undefined {
    return this.companiesById.get(id);
  }

  save(company: Company): void {
    this.companiesById.set(company.id, company);
  }
}
