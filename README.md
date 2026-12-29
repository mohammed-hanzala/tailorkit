# TailorKit

Tailors a resume to a job description without inventing facts. Free to use: no API key or outside services needed.

1. **Profile:** import a resume (PDF, Word or pasted text) and check it, or fill it in yourself.
2. **Skills:** paste a job description and say which of its skills you have.
3. **Edit:** choose lines, accept or write new wording, and see every change.
4. **Preview:** choose a template, check the real PDF and download it. Every download is saved and never changes.

No job in mind yet? Make a **general resume**: the same Edit and Preview steps, without a job description. Each person has
one, pinned above their applications.

## Setup

Requires Node 22+ and pnpm.

```sh
pnpm install
pnpm exec playwright install chromium
pnpm dev
```

Open <http://localhost:3000>. Data is stored in `.data/`, and everything runs on this computer.

## Importing a resume

Files are read by the app itself, up to 5 MB and 10 pages, and aren't kept. Rules sort the text into sections, then the
user checks the result beside the original. Lines that aren't in the profile are highlighted by comparing words, so this
also catches what the rules lose. Nothing is saved until the user says so.

- Scans and pictures of text can't be read. Paste the text instead.
- Two-column files depend on the order the PDF was written in, and unusual layouts may be sorted badly. The page offers a
  prompt for a free AI chat as a second try. Names, emails, phone numbers, links and references are taken out of it, and
  wording the chat makes up is pointed out.
- Only English headings are recognized.

`pnpm run eval:import dev` and `pnpm run eval:import unseen` score the sorting on fictional resumes. Improve the rules with
the `dev` ones only, so that the `unseen` ones stay a fair test.

## The example profile

Anyone can look around with a made-up profile (`samples/resume.json`). "Clear the example" deletes it and every resume made
with it. Once the profile has another name, that button is gone, and a warning lists the made-up facts that are left.

## Better results from a free AI chat

The built-in rules find skills well but can't rewrite a sentence creatively. In the Skills step, copy the prompt into
any AI chat and paste its reply back. The prompt contains the job description and the profile, without the name and
contact fields. Replies are checked like everything else: requirements must quote the job description, and wording is
only a suggestion until accepted.

## Connecting Claude (optional, paid)

```sh
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Copy `.env.example` to `.env.local` and set `LLM_PROVIDER=anthropic`, plus `ANTHROPIC_API_KEY` if you use a key.
Restart the app afterwards. Job descriptions and profile facts are then sent to Claude; the
name and contact fields are not. The default model, Claude Opus 5.6, requires 30-day data retention.

To try a cheaper model, set `LLM_MODEL` to `claude-sonnet-5-6` or `claude-haiku-5-5`.

To use another provider, implement `LlmClient` (`src/llm/client.ts`) and add it to `src/llm/index.ts`.

## How matching works

| State | Meaning | Decided by |
|---|---|---|
| Matched | The skill is listed in the profile, allowing for aliases such as K8s | Code only |
| Likely match | A fact in the profile points to it, or the job adds a condition such as "3+ years" | Code, or AI if used; the user confirms |
| Missing | Nothing in the profile supports it | Neither found anything |

Every requirement shows its quote from the job description. Requirements whose quote isn't in the text are dropped.

## How claims are kept true

- A skill is added only after the user says they have it, and only to that application unless they also save it to their
  profile.
- Edits are compared with the original line. New numbers, skills, names, bigger roles, results or a lot of new wording
  must be confirmed before the PDF can be downloaded.
- These checks can't judge meaning, so every change is also shown word by word.

## Templates

Classic, Modern and Formal are all single-column with real text, and a test reads each one's PDF back to check that
applicant-screening software can. "Fit to one page" measures the real PDF of the chosen template. It hides
the lines least relevant to the job first. A general resume has no job, so extra bullet points go first: from older jobs,
then projects, then the newest job. Every job keeps at least one. New applications start with the template used last.

To add one: create a folder in `src/templates/` like `modern/`, add it to `catalog.ts` and `index.ts`, and run
`pnpm run previews`. The tests then cover it, including that its `layout` numbers are exact. Bump `version` on any visual
change. Font licenses are in each template's `fonts/` folder.

## Saved versions

Downloading stores the resume content, the template version and the PDF itself in the `snapshots` table. Old versions are
served from that stored PDF, never printed again, so later changes to the profile, edits or template can't alter them.
Downloading an unchanged resume reuses the latest version.

## Deleting data

Each application can be deleted from the list, along with its saved versions. The Account page deletes
the account and everything stored about its user. A new table is covered once it is added to `USER_TABLES` in
`src/db/userData.ts`; a test fails if one is forgotten.

Postgres can keep traces of deleted rows in its files for a while. To remove those from this computer too, stop the app and
delete the `.data` folder.

## Measuring accuracy

`evals/cases/` holds 34 fictional job descriptions, each with the results a correct analysis should give.

```sh
pnpm run eval                             # the model the app is set to use
pnpm run eval --model claude-haiku-5-5    # another Claude model
pnpm run eval --case 07                   # only cases whose name contains "07"
```

Each run prints every mistake, a summary, the time taken and the approximate cost, and saves details in
`output/evals/`. Runs with Claude cost money. **Wrongly marked Matched** matters most, because users have no reason
to double-check those. Results vary a little between runs, so treat differences of a few points as noise.

To add a case, copy a file in `evals/cases/`. Each expected line is
`state | required or preferred | accepted names; separated by semicolons | quote`. Use `ignore | any` for things that
could fairly be included or left out. `pnpm test` checks that labels agree with the profile and the quotes exist.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Runs the app, reachable only from this computer |
| `pnpm test` / `pnpm typecheck` | Checks the code |
| `pnpm run reset-password <email>` | Gives an account a new password |
| `pnpm run eval` | Scores matching against the labelled job descriptions |
| `pnpm run eval:import [dev\|unseen]` | Scores resume importing against the labelled resumes |
| `pnpm run previews` | Retakes the pictures in the template picker |
| `pnpm run export [input.json] [output.pdf] [template]` | Creates a PDF from a resume JSON file, without the app |
| `pnpm run compare [reference.pdf] [actual.pdf]` | Lists layout differences, line by line |
| `pnpm db:generate` | Creates a migration after changing `src/db/schema.ts` |
| `pnpm db:migrate` | Updates the Postgres server in `DATABASE_URL`; the local database updates itself |

## Structure

- `src/app/`: pages, forms and server actions. Colors, spacing and shared pieces are in `globals.css`, screen styles in `styles/`
- `src/assistant/`: the prompt for AI chats and the import of their replies
- `src/auth/`: accounts, guests, passwords and sessions
- `src/db/`: tables and queries; every query takes a `userId`
- `src/import/`: reads PDF, Word and pasted resumes and sorts them into a profile
- `src/llm/`: the language model wrapper and its providers
- `src/matching/`: requirement extraction and three-state matching
- `src/offline/`: the rules that read job descriptions without AI
- `src/tailoring/`: ranking, wording, fact checks, diffs and fitting to one page
- `src/profile/`, `src/resume/`: content schemas, with no layout details
- `src/templates/`, `src/export/`, `src/pdf/`: templates, PDF export and layout checks
- `evals/`: labelled job descriptions and resumes, and the scoring scripts
- `samples/`, `tests/fixtures/`: fictional data only

## Accounts

People sign up with an email and password. Passwords are hashed with scrypt, and sessions last 30 days in an HTTP-only
cookie. Changing a password logs out every other browser. After 10 wrong passwords in 15 minutes, an account can't be
logged in to until the 15 minutes are over.

On a local database, data from before accounts existed moves to the first account created directly, not through a guest.

**Guests** can use everything without signing up. A guest is a row in `users` without an email or password, so the same
rules keep their data private. Signing up fills those in and keeps their work. Otherwise a guest's session ends after 7
days and their data is deleted, the next time anyone opens a page. Logging in to an existing account deletes the guest's
data, and the login page says so first.

There are no reset emails yet. Whoever runs the app can give an account a new random password. With a local database, stop
the app first. For a deployed one, set `DATABASE_URL` to its database when running this:

```sh
pnpm run reset-password you@example.com
```

## Deploying with Docker

The `Dockerfile` builds the app and installs Chromium with everything it needs to make PDFs. It works on any host that runs
containers over HTTPS. Without HTTPS, browsers won't keep the login cookie.

On Render: create a Web Service with the Docker runtime, leave the Docker command empty, set the health check path to
`/login`, and add the variables below.

| Variable | Needed? | Value |
|---|---|---|
| `DATABASE_URL` | Yes | Connection string of a Postgres server |
| `PORT` | No | Render sets it |
| `LLM_PROVIDER` | No | `anthropic` to use Claude (paid). Leave out for the free built-in rules |
| `ANTHROPIC_API_KEY` | Only with Claude | Your API key, stored as a secret |
| `LLM_MODEL` | No | A cheaper Claude model |

With `DATABASE_URL` set, `.data/` isn't used and starts empty on the server: local accounts and resumes aren't copied.
Each start updates the tables first, and the app won't start if that fails or `DATABASE_URL` is missing.

Secure connections depend on the database. `sslmode` goes at the end of the address, as in `...?sslmode=verify-full`:

- **Render Postgres, same region:** use the internal URL as it is.
- **Neon, or Render's external URL:** use `sslmode=verify-full`, which encrypts the connection and checks the server's
  certificate.
- **Certificates that aren't publicly trusted, such as Supabase's:** `sslmode=no-verify` encrypts the connection without
  checking who is at the other end. To check that too, add the provider's certificate file and point `sslrootcert` at it.

Run one instance to begin with: two starting at once could both try to update the tables.

Before sharing the address widely:

- Add limits per visitor for starting as a guest, signing up, logging in, importing files and creating PDFs. Guests
  make this essential, since each PDF runs a real browser on the server. Only password guesses per account are limited.
- Verify email addresses. Until then, people can sign up with an address that isn't theirs.

## Personal data

Never commit real resumes. `.data/`, `private/`, `output/`, and any `.tex`, `.pdf` or `.docx` in the project root are
ignored by Git.
