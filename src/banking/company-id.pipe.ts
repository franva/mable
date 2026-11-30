import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

// Lower-case words with hyphens between them, for example "alpha-sales".
const COMPANY_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_LENGTH = 50;

/** Accepts a company ID from the URL, or answers 400. */
@Injectable()
export class CompanyIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (value.length > MAX_LENGTH || !COMPANY_ID_PATTERN.test(value)) {
      throw new BadRequestException(
        'The company ID must be 1 to 50 characters: a-z, 0-9 and single hyphens between them',
      );
    }
    return value;
  }
}
