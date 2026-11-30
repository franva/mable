import { BadRequestException } from '@nestjs/common';
import { CompanyIdPipe } from './company-id.pipe.js';

describe('CompanyIdPipe', () => {
  const pipe = new CompanyIdPipe();

  it.each(['alpha-sales', 'acme', 'company-42', 'a'.repeat(50)])(
    'accepts "%s"',
    (id) => {
      expect(pipe.transform(id)).toBe(id);
    },
  );

  it.each([
    '',
    'Alpha-Sales',
    'alpha sales',
    '../etc',
    '-acme',
    'acme-',
    'a--b',
    'a'.repeat(51),
  ])('rejects "%s"', (id) => {
    expect(() => pipe.transform(id)).toThrow(BadRequestException);
  });
});
