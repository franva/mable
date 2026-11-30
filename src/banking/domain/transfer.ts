import { Money } from './money.js';

/** A request to move money from one account to another. */
export class Transfer {
  constructor(
    readonly from: string,
    readonly to: string,
    readonly amount: Money,
  ) {}
}
