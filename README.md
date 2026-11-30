# Mable Back End Code Challenge

A simple banking service. It loads the account balances of a company from a CSV file. It then applies the transfers of one day from a second CSV file. No transfer can take an account below $0.

The challenge text is in [MABLE_BACK_END_CODE_TEST.md](MABLE_BACK_END_CODE_TEST.md). The service uses TypeScript, Node.js and NestJS. The tests use Vitest.

## Change history

The newest version is first.

| Version | Date       | Type     | Change                                                                                                              |
| ------- | ---------- | -------- | ------------------------------------------------------------------------------------------------------------------- |
| v2      | 2026-11-30 | Breaking | All routes start with `/companies/:companyId`. The service keeps the accounts of each company apart.                |
| v2      | 2026-11-30 | Breaking | A bad row or a duplicate account in a balances file no longer rejects the file. The service skips only that row.    |
| v2      | 2026-11-30 | Breaking | The reply to a balances upload is a report: summary, rejected rows and accounts. In v1 it was the account list.     |
| v2      | 2026-11-30 | Added    | A text file records each row that failed, with the file name, line number, reason and row text.                     |
| v2      | 2026-11-30 | Added    | A company cannot apply the same file two times. The service compares SHA-256 hashes of the content and answers 409. |
| v2      | 2026-11-30 | Changed  | The test page has a company ID field and shows the rows that failed in both files.                                  |
| v2      | 2026-11-30 | Changed  | The `Company` domain model replaces `Bank`. `CompanyRepository` stores the companies, so the service holds no data. |
| v2      | 2026-11-30 | Changed  | The service writes no error report if the company ID or the file name is blank.                                     |
| v1      | 2026-11-30 | Added    | First version: load balances, apply transfers and list accounts for one company. Test page and tests.               |

## Requirements

Node.js 24.15+ or 26+ (developed on 26.13.0).

## Run it

```bash
npm install
npm run start:dev
```

Open <http://localhost:3000>. Upload `mable_account_balances.csv`, then upload `mable_transactions.csv`. Set the `PORT` environment variable to use a different port.

You can do the same from a terminal. Use `curl.exe` in Windows PowerShell.

```bash
curl -F "file=@mable_account_balances.csv" http://localhost:3000/companies/alpha-sales/accounts/balances
curl -F "file=@mable_transactions.csv" http://localhost:3000/companies/alpha-sales/transfers
curl http://localhost:3000/companies/alpha-sales/accounts
```

These are the expected balances after the example files:

| Account          |  Balance |
| ---------------- | -------: |
| 1111234522226789 |  4820.50 |
| 1111234522221234 |  9974.40 |
| 2222123433331212 |  1550.00 |
| 1212343433335665 |  1725.60 |
| 3212343433335755 | 48679.50 |

The service keeps its data in memory. Restart it if you want to upload the example files again.

## Test it

```bash
npm test           # unit tests
npm run test:e2e   # HTTP tests, which include the example files
npm run test:cov   # both, with a coverage report
npm run lint
```

## API

An upload is `multipart/form-data` with the CSV file in the field `file`. The maximum size is 1 MB.

A company ID has 1 to 50 characters: `a-z`, `0-9` and single hyphens between them. An example is `alpha-sales`. A company starts to exist when its first balances file loads.

| Request                                       | Success | Result                                       | Errors                                                                                  |
| --------------------------------------------- | ------- | -------------------------------------------- | --------------------------------------------------------------------------------------- |
| `POST /companies/:companyId/accounts/balances` | 201     | Summary, rejected rows and loaded accounts   | 400 bad company ID, no file, no rows or no valid row; 409 file already processed; 413   |
| `GET /companies/:companyId/accounts`          | 200     | Current balances (empty before a load)       | 400 bad company ID                                                                      |
| `POST /companies/:companyId/transfers`        | 200     | Summary, one result for each row, balances   | 400 bad company ID, no file or no rows; 409 no balances or file already processed; 413  |

Both files have no header row:

- Balances: `account,balance`
- Transfers: `from,to,amount`

## Error reports

If a row fails, the service writes one text file for that upload. It writes no file if the company ID or the file name is blank. The reply gives the path in `errorReport`. The default folder is `reports/` in the folder where the server starts. Set the `ERROR_REPORT_DIR` environment variable to use a different folder.

```
File: day1.csv
Company: alpha-sales
Created: 2026-11-30T06:12:37.882Z
Failed rows: 2

Line 1: INSUFFICIENT_FUNDS | 1111234522226789,1212343433335665,999999.00
Line 2: INVALID_ROW (Expected 3 fields, got 1) | bad row
```

The reasons are:

- Both files: `INVALID_ROW`
- Balances file: `DUPLICATE_ACCOUNT`
- Transfers file: `UNKNOWN_SOURCE_ACCOUNT`, `UNKNOWN_DESTINATION_ACCOUNT`, `SAME_ACCOUNT`, `NON_POSITIVE_AMOUNT`, `INSUFFICIENT_FUNDS`, `BALANCE_LIMIT_EXCEEDED`

## Design

```
src/banking/
  domain/                  Business rules, independent of NestJS
    money.ts               Amounts as integer cents
    account.ts             16 digit number; balance never below zero
    transfer.ts            From, to, amount
    company.ts             Accounts, all-or-nothing transfers, processed files
  csv.parser.ts            CSV text to domain objects, row by row
  company.repository.ts    Stores the companies in memory
  banking.service.ts       Runs the files; holds no data
  error-report.writer.ts   Writes the text file of failed rows
  company-id.pipe.ts       Checks the company ID in the URL
  banking.controller.ts    HTTP only
public/index.html          Page to try the API by hand
```

- **Money is never a float.** TypeScript has no decimal type. The service reads each amount from text directly into integer cents.
- **A `Map` keyed by account number** holds the accounts. It gives direct lookup and keeps the order of the file.
- **The application is the bank.** It serves companies, and each company has its accounts.
- **A repository holds the companies** in a second `Map`, keyed by company ID. The service stays stateless, and a database version changes the repository.
- **No database.** The brief asks for a simple system. The data is in memory, and a restart removes it.

## Assumptions

The brief does not answer these questions.

### Companies

1. Alpha Sales is a company, and the example files belong to it. The brief gives the starting balances of the accounts of its customers. In `MABLE_BACK_END_CODE_TEST.md`, that sentence and the column names "Account" and "Balance" share one table header.
2. Each row of a balances file is one account and its balance. The service does not need to know which customer owns an account. One customer can own more than one account.
3. The files do not name a company. The company ID in the URL does that.
4. The brief asks for one company. Version 2 supports more companies and keeps them apart. A transfer cannot move money to an account of a different company. The service does not compare account numbers between companies.

### Files and transfers

5. The service applies transfers in file order. A later row can spend money that an earlier row received.
6. The service skips a row that fails and continues with the other rows. This applies to both files.
7. If an account is two times in a balances file, the first row wins.
8. A balances file without a valid row changes nothing.
9. A new balances file replaces all accounts of that company. An account from a skipped row is not in the new set. A corrected file also resets the balances, which removes the effect of earlier transfers.
10. A balance can be exactly 0.00.
11. An amount has a maximum of two decimal places. It has no sign, thousands separator or quotes.

### Duplicate files

12. "Same file" means the same content. The file name is not important. One different byte, such as a different line ending, makes a different file.
13. The service records a file only if it changed the balances. For example, you can send a transfers file again if all its rows failed.
14. Each company has its own record. A new balances file does not remove it.
15. Two days with exactly the same transfers look like one file, so the service rejects the second day. A batch ID or a date in the file can solve this.

## Out of scope

- There is no authentication, so a client can use any company ID. Do not expose the service to an untrusted network.
- There is no database. A restart removes the accounts and the record of processed files. The error reports stay on disk.
- The service runs as one instance only.
- The service does not delete old error reports.
