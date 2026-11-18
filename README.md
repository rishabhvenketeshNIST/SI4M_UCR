# AI4M Use Case Repository

A web application for collecting AI-in-manufacturing use cases and turning them into standards intelligence for standards development organizations (SDOs).

Manufacturers describe how they applied AI through a structured questionnaire. The repository publishes approved use cases, makes them searchable by meaning and by facet, and aggregates them into a standards landscape, a reviewable register of standards gaps with evidence, transparent prioritization, a development roadmap, verification and validation analysis, and committee-ready technical contribution packages.

**Status: alpha.** The application runs locally or in Docker on SQLite. The 200 use cases it ships with are synthetic demonstration data.

---

## Contents

- [What it does](#what-it-does)
- [Quick start](#quick-start)
- [Run with Docker](#run-with-docker)
- [Configuration](#configuration)
- [Accounts and roles](#accounts-and-roles)
- [Submitting and approving use cases](#submitting-and-approving-use-cases)
- [The questionnaire](#the-questionnaire)
- [Browsing and search](#browsing-and-search)
- [SDO standards intelligence](#sdo-standards-intelligence)
- [Provenance labels](#provenance-labels)
- [Exports](#exports)
- [Demonstration data](#demonstration-data)
- [Architecture](#architecture)
- [API](#api)
- [Development](#development)
- [Extending](#extending)
- [Limitations](#limitations)

---

## What it does

**For manufacturers and researchers**

- A use-case **collection form** based on the ASTM F50 / NIST "AI for Manufacturing — Use Case Submission" questionnaire: 113 questions in 14 sections covering context, AI profile, outcomes, risk and assurance, standards used and where they fall short, deployment, agentic and physical AI, lessons learned and a standardization roadmap. Drafts save at any point; conditional sections appear only when relevant.
- An **approval workflow**: a use case stays a private draft until its owner submits it, an administrator approves it, and it becomes public. Edits to a published use case are held as a revision until approved.
- **Search** by meaning (a local embedding model, no external service) and by **facets** (every categorical answer is filterable, with sub-domain, AI technology type, sector, maturity and ISA-95 level always visible).

**For standards development organizations**

| Page | What it shows |
| --- | --- |
| **Overview** `/sdo/overview` | Where AI is applied (sector, function, AI type, ISA-95 level, maturity, outcome), which standards are in use and which submitters report as insufficient, gap categories and most-critical gaps, cross-sector and cross-technology reach, roadmap votes, barriers and economics, assurance practice. Every count drills into the matching use cases. |
| **Standards** `/sdo/standards` | Every catalog standard with usage counts, "reported insufficient" counts, spread across sectors / functions / AI types, cross-tabs by AI type and maturity, and the gaps reported alongside each standard. |
| **Gap register** `/sdo/gaps` | Submitters' gap statements consolidated into reviewable standards gaps with evidence, confidence, score and urgency votes. Statuses: candidate → reviewed → approved / merged / dismissed. |
| **Gap detail** `/sdo/gaps/[id]` | Statement, supporting use cases in their own words, score breakdown, profile, related gaps, review controls, technical contribution package, audit trail. |
| **Prioritization** `/sdo/prioritization` | Ten documented criteria, adjustable weights and presets, live ranking with per-criterion breakdown and rank sensitivity across presets. |
| **Roadmap** `/sdo/roadmap` | Gaps on a near / mid / long-term horizon from reviewer decisions or submitter votes, with dependency hints and an approved-only view. |
| **VVUQ** `/sdo/vvuq` | Verification scope and method, monitoring, failure management, model lifecycle, physical-AI de-risking; rule-derived assurance weaknesses and benchmarking opportunities. |
| **Contributions** `/sdo/contributions` | Technical contribution packages per gap with review progress and Markdown export. |

Every number on these pages is computed deterministically from published use cases. A language model is used in exactly one place, drafting the text sections of a contribution package, and everything it writes is labelled and reviewed before use.

---

## Quick start

Prerequisites: Node.js 20.9 or newer and npm.

```bash
npm install
cp .env.example .env            # set ADMIN_EMAIL; optionally RCHAT_API_KEY
npx prisma migrate deploy       # creates prisma/dev.db
npm run db:seed                 # optional: 200 synthetic use cases (downloads a 90 MB embedding model once)
npm run dev                     # http://localhost:3000
```

Then sign up with the email you set as `ADMIN_EMAIL`. That account is approved automatically and becomes the administrator. Open **SDO Intelligence → Gap register** and press **Rebuild from use cases** to build the gap register from the seeded data.

---

## Run with Docker

The image bundles the application, migrations, the embedding runtime and the demonstration data. Docker Desktop or any Docker Engine with Compose v2 is enough.

```bash
cp .env.example .env            # set ADMIN_EMAIL and, for package drafting, RCHAT_API_KEY
docker compose up --build       # http://localhost:3000
```

- **API key.** Put `RCHAT_API_KEY=...` in `.env`, or export it in the shell before `docker compose up` (shell values override the file), or pass `-e RCHAT_API_KEY=...` to `docker run`. Without a key everything works except drafting contribution packages; the startup log says so.
- **Local model instead.** Set `LLM_PROVIDER=ollama`. The container reaches an Ollama server on the host at `host.docker.internal:11434`.
- **Administrator.** Set `ADMIN_EMAIL` before the first sign-up. Without it nobody can be approved.
- **Data.** The SQLite database lives on the `ucr-data` volume (`/data/ucr.db`) and the embedding model on `ucr-model-cache`. Both survive `docker compose down` and rebuilds. Migrations run on every start.
- **Demonstration data.** `SEED_SYNTHETIC=true` loads the 200 synthetic use cases into an empty database on first start (a few minutes). Rebuild the gap register afterwards as the administrator.
- **Port and HTTPS.** `UCR_PORT` sets the published port. Set `COOKIE_SECURE=true` when served over HTTPS behind a reverse proxy.

Without Compose:

```bash
docker build -t ai4m-ucr .
docker run -d -p 3000:3000 \
  -e ADMIN_EMAIL=you@example.org -e RCHAT_API_KEY=... \
  -v ucr-data:/data -v ucr-model-cache:/app/.cache ai4m-ucr
```

---

## Configuration

All configuration is through environment variables (`.env` locally; `.env` or the environment in Docker). `.env.example` documents every setting.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | SQLite file, e.g. `file:./dev.db` (relative to `prisma/`). Docker sets `file:/data/ucr.db`. |
| `ADMIN_EMAIL` | yes | The account that signs up with this email is approved automatically and becomes the administrator. Notification emails go here. |
| `LLM_PROVIDER` | no | `rchat` or `ollama`. Unset: `rchat` when `RCHAT_API_KEY` is set, otherwise `ollama`. |
| `RCHAT_API_KEY` | no | API key for NIST Research Chat (rchat.nist.gov → Settings → Account → API keys). Enables package drafting. |
| `RCHAT_MODEL` | no | Model name; the model must support forced function calling. Default `gpt-oss-120b`; this deployment uses `Beam-1.0-501B-A23B-NVFP4`. |
| `RCHAT_BASE_URL` | no | Default `https://rchat.nist.gov`. |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | no | Local model. Defaults `http://localhost:11434` and `llama3.1:8b`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | no | Email notifications for account requests and review decisions. Unset: messages are logged to the console instead. |
| `COOKIE_SECURE` | no | `true` when served over HTTPS. |
| `EMBEDDING_CACHE_DIR` | no | Where the embedding model is cached. Default `./.cache`. |
| `ALLOWED_DEV_ORIGINS` | no | Comma-separated LAN addresses or hostnames allowed to load the development server's bundles. |
| `SEED_SYNTHETIC` | no | Docker only. `true` seeds the demonstration data into an empty database. |
| `UCR_PORT` | no | Docker Compose only. Host port to publish (default 3000). |

---

## Accounts and roles

Anyone can read published use cases and the SDO pages. Writing requires an account, and accounts are gated behind administrator approval.

| Role | Can |
| --- | --- |
| Anonymous | Browse, search, read all SDO pages, download exports. Only published use cases are ever visible. |
| Approved user | Submit and edit their own use cases; generate and review technical contribution packages. |
| Administrator | Approve accounts; approve or reject submissions and revisions; rebuild the gap register; record gap review decisions, priority overrides and roadmap timeframes; mark a package as approved. |

Sign-up requests appear on the administrator's `/admin` page and, when SMTP is configured, by email. Sessions are cookie-based and last 30 days.

---

## Submitting and approving use cases

1. **Draft.** A signed-in user fills in the form at `/submit`. Only the title is required to save a draft. Drafts are private to their owner and to administrators.
2. **Submit.** Submitting validates every required question that is visible given the answers so far. The use case becomes *pending*; the administrator is notified.
3. **Review.** At `/admin` the administrator approves (the use case becomes *published* and public) or requests changes with a note (it returns to *draft*). Owners can withdraw a pending submission.
4. **Revise.** Owners can edit a published use case at any time. The edit is stored as a *revision* and shown to the administrator as a diff; the public version does not change until the revision is approved.

Owners see all of their use cases and their status at `/my-use-cases`.

---

## The questionnaire

The form is defined as data in `src/lib/formDefinition.ts`: sections, questions, option lists, show-when rules and flags. The renderer, validation, facet filters, search index, charts and SDO analytics all derive from that one definition, so changing the form means editing one file. Answers are stored as a JSON document per use case keyed by question id; categorical answers are mirrored into a facet table for indexed filtering. No database migration is needed when the form changes.

Sections: Submitter · Identification · Manufacturing context · AI profile · Narrative · Outcomes · Risk and assurance · Standards · Gap drafting (optional) · Deployment · Agentic AI (when selected) · Physical AI (when selected) · Lessons learned (optional) · Roadmap.

Each question carries its source questionnaire number in a comment for traceability. The source PDF is in `docs/`.

---

## Browsing and search

`/browse` combines two mechanisms:

- **Semantic search**: describe a problem in plain language. The query is embedded with a small sentence-embedding model that runs in-process (`all-MiniLM-L6-v2` via ONNX) and ranked against every published use case by cosine similarity. No API key and no network call at query time.
- **Facet filters**: one multi-select per categorical question (about 45, grouped by form section). Values within a filter match any; filters combine with AND, and with the semantic query.

Filters are also encoded in the URL (`/browse?subDomain=qualityInspection&standardsUsed=opcUa`), which is how every bar and cell on the SDO pages links to its use cases.

---

## SDO standards intelligence

### Standards catalog and applicability

`src/lib/standardsCatalog.ts` holds the standards the repository knows about: name, organization and committee as publicly designated, domain, what the standard covers, an applicability rule over the structured answers, the gap categories it partially addresses, and overlaps and complements. Every record carries `attribution: "public"`; nothing about committee membership or unpublished work is asserted.

Each use-case page shows a **Standards applicability** block:

| Status | Meaning | Source |
| --- | --- | --- |
| Reported use | The submitter selected the standard | Submitter |
| Reported limitation | The submitter's "where standards fall short" text names the standard (matched on word boundaries, including acronyms and numeric designations) | Submitter |
| Coverage gap | A standard the submitter uses should address a gap category they still report | Rule |
| Potential applicability | A catalog rule matches the use case but the standard was not reported | Rule |

### Gap register

1. Each published use case's free-text "most critical gap" statement is embedded with the local model (cached on the use case).
2. Within each gap category, statements are clustered greedily against cluster medoids (cosine ≥ 0.5), with medoids recomputed as the most central member. The procedure is order-independent and tested.
3. Each cluster becomes a gap. Its title and description are the central submitter statement, not model output. Evidence links carry a source (`critical`: statement clustered here; `category`: category selected, statement elsewhere; `manual`: added by a reviewer) and a confidence.
4. Aggregates (support, sectors, AI types, maturity, outcomes, safety, barriers, urgency votes, economics, standards coverage, verification, statement consistency) are stored on the gap.

Rebuilding is an administrator action. Gaps are matched to existing records by a deterministic key, so review status, notes, manual priorities, roadmap decisions and manual evidence links survive a rebuild. Related gaps are suggested by similarity but never merged automatically.

### Prioritization

`scoreGap()` in `src/lib/prioritization.ts` returns a 0–100 weighted average of ten criteria, each a value in [0, 1] with a plain-language explanation:

prevalence · deployment impact · safety criticality · economic impact · urgency · transferability · technology relevance · evidence strength · existing coverage gap · research readiness

Weights come from presets (`balanced`, `equal`, `safety-first`, `economic-first`, `urgency-first`) or the sliders. The ranking shows every gap's rank under every preset so a reader can tell which priorities depend on the weighting. A confidence level is derived from evidence volume and statement consistency. Administrators may record a manual priority with a mandatory justification; computed and manual values are always shown together.

### Roadmap

A gap's horizon is the reviewer's recorded decision where one exists; otherwise the plurality of submitters' timeframe votes, with ties going to the nearer term; otherwise mid-term. Within a horizon gaps are ordered by score. Nearer-term gaps in the same category are listed as dependencies. An approved-only view shows what reviewers have signed off.

### VVUQ and benchmarking

`src/lib/vvuq.ts` tallies verification scope and method, monitoring cadence and scope, failure management, model lifecycle and physical-AI de-risking, then applies fixed rules to surface assurance weaknesses (model-only validation, safety-critical without assurance, production without verification, benefits claimed without verification) and benchmarking opportunities. Each item lists the use cases it rests on.

### Technical contribution packages

For any gap, an approved user can generate a package with 21 sections: gap title, problem statement, manufacturing context, affected industries, relevant AI technologies, supporting use cases, existing standards, their reported limitations, current workarounds, proposed standardization opportunity, potential scope, potential technical requirements, interfaces and data requirements, performance metrics, test methods, verification and validation considerations, uncertainty quantification considerations, safety and risk considerations, research needs, suggested timeframe, and potential responsible organizations.

- **Evidence sections** are computed or quoted verbatim from the supporting use cases, with use-case references.
- **Draft sections** are written by the language model from that evidence only. It must cite references, use "should" rather than "shall", and list its assumptions and the points where evidence is insufficient. Provider, model and prompt version are stored with the package.
- **Review.** The model's text is never overwritten. Reviewers edit any drafted section in place (stored separately and labelled *reviewer-edited*), record a verdict per section (*accepted* / *needs work*) with a note, and move the package through *draft → under review → approved* (approval is administrator-only). **Regenerate with feedback** sends the verdicts and notes to the model and carries accepted sections over unchanged.

### Audit

Every rebuild, gap review decision, priority override, roadmap decision, package generation, package edit or verdict, and export writes an `AuditEvent` with the acting user. The gap page shows its trail.

---

## Provenance labels

Every element on the SDO pages carries one of five labels so a reader always knows where a statement came from:

| Label | Meaning |
| --- | --- |
| **Computed** | A deterministic count, cross-tab, score or timeframe over published use cases |
| **Submitter-reported** | Taken verbatim from what a submitter entered; not independently verified |
| **Inferred** | Derived by a documented rule or by text similarity from the local embedding model; no generative model involved |
| **AI-drafted** | Written by the language model from the evidence shown; requires human review |
| **Human-reviewed** | A reviewer recorded a decision on, or rewrote, this item |

---

## Exports

| Export | Formats | Endpoint |
| --- | --- | --- |
| Standards gap assessment | CSV, Markdown | `GET /api/sdo/export/gaps?format=csv\|md` |
| Standards landscape | CSV, Markdown | `GET /api/sdo/export/landscape?format=csv\|md` |
| Standards development roadmap | CSV, Markdown | `GET /api/sdo/export/roadmap?format=csv\|md` |
| Technical contribution package | Markdown (with review state per section) | `GET /api/sdo/export/package?id=<gapId>` |

Exports are computed from published use cases only.

---

## Demonstration data

`npm run db:seed` loads 200 synthetic use cases from `prisma/data/synthetic/`. They are published and flagged `synthetic`, which every page displays. The scenarios are plausible and cover every option of the form so that each filter, chart and SDO analytic has data, but the organizations, numbers and quotations are fabricated. Conclusions drawn from them illustrate the pipeline, not the state of manufacturing AI.

`npm run db:seed -- --all` wipes every use case first. Either way the consolidated gap register is cleared and should be rebuilt afterwards.

---

## Architecture

Next.js (App Router, React 19, TypeScript, Tailwind) with Prisma on SQLite, all in one deployable. There is no separate backend.

```
                              Collection
  /submit ──▶ UseCaseForm ──▶ validateAnswers ──▶ UseCase.answers (JSON) + UseCaseFacet rows
                                                   status: draft → pending → published
                                                   UseCaseRevision for edits after publication
                                                   ▼
                                     published use cases only
          ┌──────────────────┬──────────────────┬──────────────────┐
   standardsMapping.ts   sdoAnalytics.ts     vvuq.ts          embeddings.ts (local MiniLM)
   applicability rules   landscape, usage,   tallies, rules        │
                         gaps, adoption                            ▼
                                                      gapIntelligence.ts ── StandardsGap + evidence links
                                                                   ▼
                                                      prioritization.ts ── roadmap.ts
                                                                   ▼
                                                      contributions.ts ── llm.ts generateStructured()
                                                      evidence (computed) + draft (AI) → GapPackage
                                                      packageReview.ts (edits, verdicts, guided regeneration)
                                                                   ▼
                      /sdo/* pages · /api/sdo/export/* · AuditEvent
```

**Data model** (`prisma/schema.prisma`): `UseCase` (identity, workflow, submitter columns, answers JSON, embeddings), `UseCaseFacet`, `UseCaseRevision`, `StandardsGap`, `StandardsGapUseCase`, `GapPackage` (content, provider, model, prompt version, review state), `AuditEvent`, `User`, `Session`. SQLite is used for simplicity; the Prisma datasource can be switched to PostgreSQL without application changes.

**Key files**

```
src/lib/formDefinition.ts       The questionnaire as data
src/lib/validation.ts           Draft- and submit-level validation
src/lib/useCaseData.ts          answers ⇄ columns / facets / serialized shape; search text; diff
src/lib/useCaseStore.ts         Save helpers (embedding + facet sync)
src/lib/useCaseWorkflow.ts      Visibility and edit rules, revisions, status summaries
src/lib/queryFilters.ts         Facet filter contract shared by list, search and SDO pages
src/lib/filterConfig.ts         Filter panel generated from the definition
src/lib/embeddings.ts           Local sentence embeddings
src/lib/standardsCatalog.ts     Standards records, applicability rules, mention detection
src/lib/standardsMapping.ts     Per-use-case applicability view
src/lib/sdoAnalytics.ts         Overview and landscape aggregates
src/lib/gapIntelligence.ts      Gap register: clustering, evidence, aggregates, rebuild
src/lib/prioritization.ts       Criteria, weights, presets, sensitivity
src/lib/roadmap.ts              Horizon resolution and roadmap assembly
src/lib/vvuq.ts                 VVUQ tallies, weaknesses, opportunities
src/lib/contributions.ts        Package evidence + draft generation
src/lib/packageReview.ts        Reviewer edits, verdicts, carry-over, guidance
src/lib/llm.ts                  Provider selection and the schema-forced structured call
src/lib/audit.ts                Audit events
src/lib/auth.ts, email.ts       Sessions, roles, notifications
src/app/                        Pages and API routes (App Router)
src/components/                 Form, detail view, SDO widgets
prisma/                         Schema, migrations, seed script and synthetic data
tests/                          Unit tests (node:test)
docker/, Dockerfile, docker-compose.yml
```

---

## API

All routes return JSON. Reads of use cases are limited to published records unless the caller owns the record or is an administrator.

| Route | Methods | Access | Purpose |
| --- | --- | --- | --- |
| `/api/auth/signup`, `/login`, `/logout`, `/me` | POST / POST / POST / GET | public | Accounts and sessions |
| `/api/admin/account-requests`, `/[id]` | GET, PATCH | admin | Approve or reject accounts |
| `/api/admin/reviews`, `/[kind]/[id]` | GET, PATCH | admin | Submission and revision queue, decisions |
| `/api/use-cases` | GET, POST | public read / user write | List (facet filters as query parameters), create |
| `/api/use-cases/[id]` | GET, PUT, DELETE | owner / admin for writes | One use case |
| `/api/use-cases/[id]/withdraw`, `/revision` | POST | owner | Withdraw a submission; manage a revision |
| `/api/use-cases/[id]/standards` | GET | same as use case | Standards applicability view |
| `/api/search` | POST | public | Semantic search with optional facet filters |
| `/api/sdo/overview`, `/standards`, `/vvuq` | GET | public | Aggregates for the current facet filters |
| `/api/sdo/gaps` | GET, POST | public / admin | Scored gap register; rebuild |
| `/api/sdo/gaps/[id]` | GET, PATCH | public / admin | Gap with evidence; review, override, timeframe, wording |
| `/api/sdo/gaps/[id]/package` | GET, POST | public / approved user | Latest package; generate (optionally guided by a previous package's feedback) |
| `/api/sdo/gaps/[id]/package/[pkgId]` | GET, PATCH | public / approved user | Edit a section, record a verdict or note, set status (approval admin-only) |
| `/api/sdo/prioritization` | GET, POST | public | Criteria and presets; score under given weights |
| `/api/sdo/roadmap` | GET | public | Gaps by horizon |
| `/api/sdo/export/[kind]` | GET | public | CSV / Markdown exports |

---

## Development

```bash
npm run dev          # development server
npm run build        # production build
npm start            # serve the production build
npm run typecheck    # tsc --noEmit
npm run lint         # eslint, zero warnings expected
npm test             # node:test suites in tests/
npm run db:migrate   # prisma migrate dev (new migration from schema changes)
npm run db:seed      # synthetic data
npm run db:studio    # Prisma Studio
```

Tests cover gap scoring and weight parsing, clustering determinism and thresholds, catalog consistency and applicability rules, standard-mention detection, roadmap horizon resolution, form validation, and package review merging, carry-over and guidance. Run `npm run typecheck`, `npm run lint` and `npm test` before committing.

---

## Extending

- **Change the form.** Edit `src/lib/formDefinition.ts`. Existing answers keep their keys; retired options still display and filter. Bump `FORM_VERSION` for incompatible changes.
- **Add a standard.** Add a record to `src/lib/standardsCatalog.ts` with a public attribution, an `appliesWhen` rule, the gap categories it `addresses`, and overlaps. It appears in the landscape, applicability views and coverage-gap scoring without a migration.
- **Add a prioritization criterion.** Add it to `CRITERIA`, compute it in `scoreGap()`, give it a default weight, and add a test.
- **Change the gap taxonomy.** Gap categories are the options of the `gapCategories` question; the register clusters within them automatically.
- **Switch databases.** Change the Prisma datasource provider and run `prisma migrate dev`. Nothing else depends on SQLite.
- **DOCX or PDF exports.** `src/app/api/sdo/export/[kind]/route.ts` produces structured Markdown; render it with a converter of your choice.
- **Harden authentication** before exposing the application beyond a trusted network: add CSRF protection, login rate limiting and password reset, or replace the session system with an identity provider.

---

## Limitations

- The bundled use cases are synthetic. The gaps, scores and roadmap they produce demonstrate the method, not the state of the field.
- Standards catalog attributions are public designations transcribed from the standards' publications and have not been re-verified against each organization's current committee structure.
- Clustering quality depends on the local embedding model and fixed thresholds. Reviewers are expected to merge or dismiss; nothing is merged automatically.
- Package drafts are only as good as the evidence and require expert review before any committee use.
- The Docker image is large (about 3.7 GB) because it ships the full dependency tree including the ONNX runtime.
- The session system is appropriate for a trusted or local deployment, not the open internet.
