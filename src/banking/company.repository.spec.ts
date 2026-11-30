import { CompanyRepository } from './company.repository.js';
import { Company } from './domain/company.js';

describe('CompanyRepository', () => {
  let repository: CompanyRepository;

  beforeEach(() => {
    repository = new CompanyRepository();
  });

  it('finds nothing for an unknown company', () => {
    expect(repository.find('acme')).toBeUndefined();
  });

  it('finds each saved company by its ID', () => {
    const acme = new Company('acme');
    const globex = new Company('globex');

    repository.save(acme);
    repository.save(globex);

    expect(repository.find('acme')).toBe(acme);
    expect(repository.find('globex')).toBe(globex);
  });
});
