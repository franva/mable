# Mable Back End Code Challenge

A simple banking service for one company. It loads account balances from a CSV file, then applies a day's transfers from a second CSV file. No transfer can take an account below $0.

The challenge text is in [MABLE_BACK_END_CODE_TEST.md](MABLE_BACK_END_CODE_TEST.md). It is built with TypeScript, Node.js and NestJS, and tested with Vitest.

## Requirements

Node.js 24.15+ or 26+ (developed on 26.13.0).

## Run it

```bash
npm install
npm run start:dev
```

Open <http://localhost:3000> and upload `mable_account_balances.csv`, then `mable_transactions.csv`. Set the `PORT` environment variable to use another port.

The same from a terminal (use `curl.exe` in Windows PowerShell):

```bash
curl -F "file=@mable_account_balances.csv" http://localhost:3000/accounts/balances
curl -F "file=@mable_transactions.csv" http://localhost:3000/transfers
curl http://localhost:3000/accounts
```

Expected balances after the example files:

| Account          |  Balance |
| ---------------- | -------: |
| 1111234522226789 |  4820.50 |
| 1111234522221234 |  9974.40 |
| 2222123433331212 |  1550.00 |
| 1212343433335665 |  1725.60 |
| 3212343433335755 | 48679.50 |

## Test it

```bash
npm test           # unit tests
npm run test:e2e   # HTTP tests, including the example files
npm run test:cov   # both, with a coverage report
npm run lint
```

## API

Uploads are `multipart/form-data` with the CSV in the field `file`, at most 1 MB.

| Request                   | Success | Result                                    | Errors                                            |
| ------------------------- | ------- | ----------------------------------------- | ------------------------------------------------- |
| `POST /accounts/balances` | 201     | The loaded accounts                       | 400 bad or missing file, 413 too large            |
| `GET /accounts`           | 200     | Current balances (empty before a load)    |                                                   |
| `POST /transfers`         | 200     | Summary, one result per line and balances | 400 empty or missing file, 409 no balances, 413 |

Both files have no header row:

- Balances: `account,balance`
- Transfers: `from,to,amount`

## Design

```
src/banking/
  domain/                  Business rules, independent of NestJS
    money.ts               Amounts as integer cents
    account.ts             16 digit number; balance never below zero
    transfer.ts            From, to, amount
    bank.ts                The accounts, and all-or-nothing transfers
  csv.parser.ts            CSV text to domain objects
  banking.service.ts       Holds the bank; runs files against it
  banking.controller.ts    HTTP only
public/index.html          Page for trying the API by hand
```

- **Money is never a float.** TypeScript has no decimal type, so amounts are parsed from text straight into integer cents.
- **A `Map` keyed by account number** holds the accounts: direct lookup, and it keeps the file's order.
- **No database.** The brief asks for a simple system, so state lives in memory and is lost on restart.

## Assumptions

The brief leaves these open:

1. Transfers are applied in file order, so money received earlier in a file can be spent later in it.
2. A transfer that cannot be applied is rejected on its own and the others continue. Reasons: `INVALID_ROW`, `UNKNOWN_SOURCE_ACCOUNT`, `UNKNOWN_DESTINATION_ACCOUNT`, `SAME_ACCOUNT`, `NON_POSITIVE_AMOUNT`, `INSUFFICIENT_FUNDS`, `BALANCE_LIMIT_EXCEEDED`.
3. A balance may reach exactly 0.00.
4. A balances file with any bad line or a duplicate account is rejected as a whole.
5. Loading balances again replaces all accounts.
6. Amounts have at most two decimal places and no sign, thousands separator or quotes.

## Out of scope

- Uploading the same transfers file twice applies it twice. Preventing that needs a file or transaction identifier.
- There is no authentication. Do not expose the service to an untrusted network.
- Several companies, persistence and running more than one instance.
