# Mana & Ledger — Roadmap

_Last updated: 2026-11-07_

## Contents
- [Approach](#approach)
- [Where things stand](#where-things-stand) — [next](#next), [milestones](#milestones)
- [Framework problems](#framework-problems) — [core runtime (R)](#core-runtime-r), [components and app structure (C)](#components-and-app-structure-c), [testing (Q)](#testing-q), [out of scope](#out-of-framework-scope)
- [App modules](#app-modules) — [Auth (A)](#auth--login--register-a), [Dashboard (D)](#dashboard-d), [Accounts (G)](#accounts--the-chart-of-accounts-g), [Transactions (T)](#transactions--journal-entries-t), [Settings (S)](#settings-s), [Contacts (K)](#contacts-k), [Reports (P)](#reports-p), [Invoices and bills (I)](#invoices-and-bills-i), [not yet planned](#not-yet-planned)

---

## Approach

Ledger — a sellable, multi-tenant accounting app — is the baseline project driving Mana's required feature set. Every problem is questioned from scratch and settled deliberately before it's built; nothing here is a default to fall back on.

**Build sequencing:**
1. Core framework usable with no build step (CDN-like, similar to Vue's global build)
2. SFC compilation layer on top of that working core
3. Additional dev-experience features (JSX support, etc.)

**How it's worked:** each problem is surfaced — from Ledger's own requirements and from how other frameworks have handled the same ground — then questioned, the options weighed, decided, *then* built. A page gets its wireframe before it's built.

**Documents:**
- **This roadmap** — where things stand, the problems (framework-wide, then per app module) and their status. Problems that cut across modules are tracked once, centrally, so a problem surfaced by one module stays visible to every later module that runs into it.
- **[Decision log](decisions.md)** — each settled problem: the decision, the options weighed, and why.
- **[Architecture](architecture.md)** — how Mana's code is laid out today.
- **Wireframes** — [auth](../wireframe/ledger-auth-wireframe.html), [dashboard](../wireframe/ledger-dashboard-wireframe.html), [accounts](../wireframe/ledger-accounts-wireframe.html), [transactions](../wireframe/ledger-transactions-wireframe.html), [settings](../wireframe/ledger-settings-wireframe.html), [reports and contacts](../wireframe/ledger-reports-wireframe.html), [invoices and bills](../wireframe/ledger-invoices-wireframe.html).

IDs stay fixed, so a problem can be referred to in discussion and commits: **R** core runtime, **C** components and app structure, **Q** testing, and one letter per app module (**A** auth, **D** dashboard, **G** accounts — the general ledger's, **T** transactions, **S** settings, **K** contacts, **P** reports, **I** invoices and bills — R being taken).

---

## Where things stand

### Next
Invoices and bills, step 6: bills — Purchases in the sidebar, with Bills and Credit notes (I11): a bill records what a supplier charges under their own number, unique for that supplier (I8), its lines on expense or asset accounts with the tax paid on them, against Payables (I5); payments made on it settle it first, any other the oldest (I7); edited while nothing's paid on it, voided (I6); and suppliers' credit notes made from it (I1), all as for invoices. Open in testing: the suites can move to TypeScript one by one (Q5).

### Milestones
Newest first.

- 2026-11-09 · Progress — Invoices and bills, step 5: credit notes (I1). Credit this invoice — the day, why, and how much of each line's quantity, at its price and tax — issues a credit note at once, CN-0001 on (I8), its entry the invoice's reversed; it settles that invoice first, and a credit beyond what's owed stays with the customer, settling their oldest charges. An invoice lists its credit notes and can no longer be edited or voided. Sales › Credit notes lists them; a credit note's page shows it, its entry and history, with Void (its entry out, what it credited owed again). Its entry is read-only in Transactions.
- 2026-11-09 · Progress — Invoices and bills, step 4: changing an issued invoice (I6). While nothing's paid on it and it's out of the locked period, an issued invoice has Edit — the invoice form, Save changes rewriting its entry in place — and Void, confirmed, taking its entry out; the invoice stays, marked void, its number never used again. Otherwise its page says why not. Sales › Invoices gains a Void tab. The sample gains its voided invoice, INV-0011 to Tamale Stores (I13), so the Adom draft now issues as INV-0012; no figure changes.
- 2026-11-09 · Progress — Invoices and bills, step 3: payments (I7). Record payment on an invoice's page — the day, the amount (no more than what's owed), the cedi cash or bank account it went into, a reference — makes an entry that settles that invoice first; every other payment from the customer still settles their oldest invoices, in ageing too. The invoice lists its payments, each linking to its entry, with Remove (confirmed) taking it out; the entry is read-only in Transactions. The sample's monthly payments are recorded on the invoices they pay.
- 2026-11-09 · Progress — Invoices and bills, step 2: invoices. Sales › Invoices (I11): what's owed and overdue, a tab per status with counts, a search and dates in the URL, 25 to a page. An invoice's page: its lines, totals by tax rate, what's owed, its entry and history. The invoice form: a customer, the due date from their terms, lines with an income account, quantity, price and tax rate, prices before or including tax, totals as they're typed; Save as draft or Issue invoice. Issuing numbers it (INV-0001…) and makes its entry, read-only in Transactions with a link back (I5). The sample's credit sales are now its invoices, INV-0001 to INV-0010, with a draft for Adom Traders, charged VAT at 20% instead of 16% (amending I13).
- 2026-11-08 · Progress — Invoices and bills, step 1: Settings' groundwork. Settings › Tax rates (I3): every organization starts with VAT 20% (the default), Zero-rated and Exempt; rates are added and edited in a dialog, archived, restored and deleted, with one default always. Organization gains what invoices show (address, phone, email, TIN, VAT registration number, I9); Books gains invoices' and credit notes' prefixes and next numbers, each prefix its own (I8); contacts gain an address and a TIN (amending K1).
- 2026-11-08 · Progress — Invoices and bills planned (I1–I14) and wireframed: invoices, bills and credit notes on free lines, with tax rates in Settings; issuing makes a read-only entry; payments settle their document first, any other the oldest; editable until paid, voidable while unpaid; numbered from Books; a PDF in GHS.
- 2026-11-08 · Progress — Testing: Ledger's suites no longer guess with fixed waits. The stub's answers take `stub.delay` (600 ms; the suites use 200) and it counts those on their way (`stub.pending`); `settle()` waits until there are none, and `until()` until something is true of the page — for a page part-way through loading, or a search waiting for typing to pause. Ledger's `npm test` takes about 50 seconds instead of 90, the same however busy the machine is.
- 2026-11-08 · Progress — Testing: the 69 suites are in the repos — 45 in `mana-framework/tests/` (1,178 checks, about 4 seconds) and 24 in `mana-project/tests/` (704 checks, about a minute and a half, mostly the stub's delays) — each repo's `npm test` running them with `node:test` and jsdom. Each `check()` is now a node:test test; the suites are otherwise as they were, in JavaScript for now.
- 2026-11-07 · Progress — Testing (Q1–Q7) decided: the 69 suites move into the repos, each with `npm test` — `node:test` and `node:assert`, a jsdom DOM (dev-only), TypeScript test files, one shared setup per repo; real-browser checks stay out for now. Wesley converts the first framework and Ledger suites; Claude the rest, for his review.
- 2026-11-07 · Progress — Ledger's loose files in `src/` sorted into folders: `api/` (the stub, `ApiError`, the sample), `composables/`, `exports/` (the sheet, CSV — split out — Excel, PDF and the zip), `shared/` (each module's rules and the components' helpers) and `utilities/` (formatting, the URL's query); only `main.ts` and `App.ts` stay at the root. No index files: imports name the file (`@/api/stub`). See [Ledger's source folders](decisions.md#ledgers-source-folders).
- **2026-11-07 · Milestone** — **Reports is done** (P1–P16) on a stub API, in seven steps — Contacts (K1–K6) on Receivables and Payables lines; the eight reports as sub-items of Reports, each with its period or day, Compare with and its switches in the URL; profit and loss, the balance sheet, the trial balance, the general ledger, cash flow, the VAT summary, and aged receivables and payables, every figure tracing back to its entries; and the Export menu: Print, CSV, Excel and PDF.
- 2026-11-07 · Progress — Reports, step 7: Excel (.xlsx) and PDF files in the Export menu, written by Ledger itself with no packages (P8) — the .xlsx an uncompressed zip of its XML parts, amounts as numbers, the headings frozen; the PDF on A4, turned sideways when the table is too wide, its headings repeated on every page with "Page n of N". The printed foot now shows on every printed page, in the page's margin.
- 2026-11-04 · Progress — Reports, step 6: an Export menu on every report (the menu button pattern), Print — a print stylesheet showing just the report, its title and what it covers, footed by who printed it and when — and CSV, each report giving its own sheet (P7).
- 2026-11-04 · Progress — Reports, step 5: aged receivables and payables (P13) — as at a day, a row per customer or supplier by how overdue, their payments settling their oldest charges first; totals that agree with Accounts receivable and payable; a name opens the contact. All eight reports are built.
- 2026-11-04 · Progress — Reports, step 4: the cash flow statement (the direct method: cash at the start, each account on the other side of the cash lines by its class with each class's net, the net change, the effect of exchange rates, cash at the end; the opening entry and moves between cash accounts left out; Compare with, Summary) and an account's cash-flow class in its form (P11, amending G4); the VAT summary (each Tax account's collected, paid and net, to pay or reclaim, P12).
- 2026-11-03 · Progress — Reports, step 3: the trial balance (every account's balance on a day as a debit or a credit, income and expenses since the fiscal year started, earlier years' earnings and the year's unrealised gain worked out, totals that agree; Compare with, Summary, Show zero balances) and the general ledger (each account's opening balance, lines with the balance after each, and closing balance for a period, in its own currency, with an Account filter in the URL).
- 2026-11-03 · Progress — Reports, step 2: the report frame — the reports as sub-items of Reports in the sidebar; the period (presets following the fiscal year, or custom) or a day, Compare with, Summary and Show zero balances, all in the URL; loading, error and nothing-recorded states — and profit and loss and the balance sheet, with current year earnings and earlier years' worked out, the unrealised exchange gain or loss, and drill-down to an account's entries.
- 2026-11-03 · Progress — Reports, step 1: Contacts (K1–K6) — the list, a contact's page with their ageing and lines, New and Edit, archiving and deleting; a contact (and a charge's due date, from their terms) on Receivables and Payables lines in the journal form; opening balances split by contact. The sample's credit sales and purchases name their contacts. The account picker became a generic `Picker` that a new `ContactPicker` shares.
- 2026-11-03 · Progress — Reports planned (P1–P16) with Contacts (K1–K5), which aged receivables and payables need, and wireframed.
- **2026-11-03 · Milestone** — **Settings is done** (S1–S16) on a stub API — several organizations with a role in each and a switcher in the top bar; Profile, Organization, Books and Members as sub-items of Settings; inviting and accepting by email link; roles applied across Ledger, hidden and guarded; the lock date and reference numbering in the journal form; and asking before unsaved changes are lost. C18 and C19 came with it.
- 2026-11-03 · Progress — Settings, step 4: roles across Ledger (a viewer records nothing: the actions hidden, the pages guarded, the stub refusing; the dashboard checklist only lists the steps your role can take); the lock date on the journal form, an entry's page and opening balances; the next reference from Books' prefix and number; and the journal, account and opening-balance forms asking before unsaved changes are lost. Framework: a flush runs effects in the order they were made, so a list runs before its rows (R3); `<RouterLink>` puts no whitespace inside its `<a>`.
- 2026-11-03 · Progress — Settings, step 3: Members (roles changed and people removed by the owner and admins, Make owner), invitations waiting with Resend and Revoke, Invite someone, and accepting at `/invite?token=…` — signed in, signed out (sign in, or create an account that joins at once), someone else's, expired. Framework: a `<select>`'s options are built before its attributes, so a bound `:value` finds its option.
- 2026-11-03 · Progress — Settings, step 2: its sections as sub-items in the sidebar (S1); Profile (your details, a confirmed email change, your password, your organizations with Leave), Organization (the fiscal year now moves the dashboard's periods) and Books; `role:owner,admin` middleware and "You don't have access" (S11); leaving with unsaved changes asks (S4).
- 2026-11-03 · Progress — Settings, step 1: the stub keeps organizations and their people (S16); you belong to several, with a role in each; the organization switcher in the top bar and New organization (S12), every page starting afresh on a switch (C19).
- 2026-11-03 · Progress — Leaving a page (C18): `onBeforeRouteLeave()` and `onBeforeRouteUpdate()`; and `:key` on any element or component (C19), which rebuilds it when the key changes. Settings' sections became sub-items of Settings in the sidebar (S1, revised).
- 2026-11-03 · Progress — Settings planned (S1–S16) and wireframed; it surfaces C18 (a page's leave guard) and C19 (switching organization).
- **2026-11-03 · Milestone** — **The open framework problems are solved** — HTML entities in templates (R11), R3 closed, `onWatcherCleanup()` (R15), and more of JavaScript in templates and body code (R16): template literals, `++`/`--`, `new`, spread, destructuring, loops, `try`/`catch`/`finally` and `throw`.
- 2026-11-03 · Progress — More of JavaScript (R16), step 4: loops (`while`, `do…while`, `for`, `for…of`, `for…in`) with `break` and `continue`; `try`/`catch`/`finally`; `throw`.
- 2026-11-03 · Progress — More of JavaScript (R16), step 3: destructuring in `let`/`const`, parameters (with defaults and a rest) and `m-for` aliases, which stay live in kept rows.
- 2026-11-03 · Progress — More of JavaScript (R16), step 2: template literals, `++`/`--`, `new`, and spread in arrays, calls and objects.
- 2026-11-03 · Progress — The open problems, step 1: templates decode HTML entities as the browser does (R11), which also fixes in-DOM templates using `&&` or `<`; `onWatcherCleanup()` (R15); R3 closed; R16 (more of JavaScript in templates) decided.
- 2026-11-02 · Progress — Typed object and array props (C12): `validator` and `items` type guards type a prop without a cast; the dashboard's chart is a `BarChart` component at last.
- **2026-11-02 · Milestone** — **Transactions is done** (T1–T12) on a stub API — a sample year of entries behind every figure; the list with filters and pages in the URL and the account picker; an entry's page and deleting it; the journal form, new and edit, with lines in another currency; an account's entries with a running balance; and opening balances, with their step on the dashboard checklist.
- 2026-11-02 · Progress — Transactions, step 6: opening balances (T9).
- 2026-11-02 · Progress — New and Edit account now look and work like the journal form (G4): a full-width grid, "Edit <name>", Save account or Save changes, Archive and Delete only on the account's page.
- 2026-11-02 · Progress — Transactions, step 5: an account's entries (T8), with the balance after each.
- 2026-11-02 · Progress — Transactions, step 4: the journal form, new and edit (T1–T4, T10), checked in real Chromium.
- 2026-11-02 · Progress — Transactions, step 3: an entry's page (T7) and deleting it (T5).
- 2026-11-02 · Progress — Transactions, step 2: the list (T6) — filters and pages in the URL — and the account picker (C16), checked in real Chromium.
- 2026-11-02 · Progress — Transactions, step 1: the stub's books (T12) — a generated sample year of entries, from which every balance, the dashboard's figures and its chart are worked out.
- 2026-11-02 · Progress — Template refs (C17): `ref="name"`, `useTemplateRef()`, refs in `m-for`, component instances with `expose()`. C16 (the account picker) decided.
- 2026-11-02 · Progress — New and Edit account are pages now (`/accounts/new`, `/accounts/{id}/edit`), like the journal form (G4 revised); only the archive or delete confirmation is still a dialog.
- 2026-11-02 · Progress — Transactions planned (T1–T12) and wireframed; it surfaces C16 (a searchable picker).
- 2026-11-02 · Progress — Watching a change (R15): `watch()` beside `effect()`; Ledger's hand-built watches and a store's `$subscribe()` use it.
- **2026-11-02 · Milestone** — **Accounts is done** (G1–G10) on a stub API — the chart of accounts grouped by type, with search and Show archived; the New and Edit account dialog with suggested codes; an account's page; archive, delete and restore; and the review banner that ticks off the dashboard checklist's step. Entries and opening balances wait for Transactions.
- 2026-11-02 · Progress — Accounts, step 4: archive, delete and restore (G5) — Archive for an account with entries, Delete for one without, neither for the system's own, each confirmed in a dialog; Restore on the account's page and on archived rows in the list.
- 2026-11-02 · Progress — Accounts, step 3: an account's page (G9) — its details, balance (in the base currency too, for a foreign account) and description, with Edit opening the account dialog; its entries a placeholder until Transactions.
- 2026-11-02 · Progress — Accounts, steps 1–2: the chart of accounts grouped by type, with search and Show archived (G1–G3, G7, G8); the New and Edit account dialog, with the next free code and, once an account has entries, its type, sub-type and currency locked (G2, G4).
- 2026-11-02 · Progress — Dialogs (C15): the native `<dialog>` with `m-model` and `closedby`, checked in real Chromium. Static methods that don't rely on their class moved to `src/internal/`.
- 2026-11-01 · Progress — Accounts planned (G1–G10) and wireframed; it surfaces C15 (dialogs).
- 2026-11-01 · Progress — Keeping pages alive (C14): `<RouterView keep-alive>` and `<KeepAlive>`, with `onActivated()`/`onDeactivated()`; Ledger's dashboard is as you left it when you come back, refreshing its figures in the background.
- 2026-11-01 · Progress — Lazy route components (C13): each page loads when it's first visited; every Ledger page but Sign in is lazy.
- **2026-11-01 · Milestone** — **The dashboard is done** (D1–D10) on a stub API — the sidebar layout, the period's figures, the income and expenses chart, what's owed, recent transactions, the first-run checklist for a new organization, and Create account's Currency field.
- 2026-11-01 · Progress — The dashboard, steps 1–3 — the sidebar layout with placeholder sections (D1), the figures for a period with their loading and error states (D2–D4, D10), the income and expenses chart in SVG and the Owed card (D6, D7). It surfaced C12.
- **2026-11-01 · Milestone** — **The framework pieces the dashboard needs are built** — `onMounted`/`onUnmounted` (R14), `resource()` (R12), SVG (R13), and nested routes (C11), with routes now written Laravel's way: `{param}` paths, `where` constraints, named routes and named middleware.
- 2026-10-31 · Progress — The dashboard is wireframed with its open questions (D1–D10) and the framework problems it surfaces (R12–R14, C11).
- **2026-10-29 · Milestone** — **Every Auth question is decided and built** (A1–A8), with `<Teleport>` (C7) for the toasts.
- 2026-10-29 · Progress — A2 built — the confirmation banner in a shared signed-in layout, and the confirm-email page.
- **2026-10-29 · Milestone** — **The auth pages are done** — sign in, create account, forgot and reset password, legal placeholders, and the landing page, end to end against a stubbed API.
- **2026-10-29 · Milestone** — **App-wide state (C6) is done** — stores, subscriptions, persistence with private `_` bindings, console tools, and the app event bus.
- 2026-10-28 · Progress — App-wide state (C6). Decided: stores akin to Pinia — setup-style only, installed as a plugin (`app.use(createStores())`), writable from outside, with encapsulation left to each store (`computed()`, `readonly()`). Step 1 is done: `defineStore`, `createStores`, `$id`, `$reset()`, `readonly()`; Ledger's session is a store. Step 2: `$subscribe`/`$onAction`. Step 3: persistence, and private `_` bindings. Step 4: `__MANA__.stores()`. Step 5: an app-level event bus (Vue 2's `$on`/`$emit`).
- **2026-10-28 · Milestone** — **Routing works (C5).** Step 2: `createRouter`, `<RouterView>`, `<RouterLink>`, `useRouter()`/`useRoute()`. Step 3: `router.beforeEach` guards (run in the app's context, the first navigation included) and route `meta`. In Ledger, the signed-in user is app-level state (`session.ts`, A8), the guard keeps pages to signed-in or signed-out users, and sign in → landing page → sign out works end to end. Artefacts are written in PascalCase and resolve first (C1).
- 2026-10-27 · Progress — Routing (C5) has started. Decided: the router lives in mana's core (`src/router/`, exported next to `createApp`; it can move to its own package later), uses the History API, reaches components through provide/inject, and renders through `<Component :is>`. Step 1 is done: `provide()`/`inject()`/`injectionKey()`, `app.provide()`, `app.use(plugin)`, and `<Component :is>`.
- **2026-10-24 · Milestone** — **The open framework problems before the dashboard and routing are solved.** Four groups: expressions (R10), component plumbing (C10, C3, C9), lists (R7), and the loose ends (spread `m-bind`, `$attrs`, `m-on` with an object, dynamic arguments, key and mouse modifiers, checkbox and option values, a writable model prop).
- **2026-10-24 · Milestone** — The sign-in page works end to end: typing fills `email` and `password` through TextField (`m-model`, R8 and C4), validation shows field errors, the password toggle keeps what was typed, and submitting signs in or shows the server alert.
- 2026-10-24 · Progress — Props (C2). `Button` and `TextField` declare theirs with `defineComponent()`, so the sign-in page's labels, field errors, password toggle and button state all work.
- 2026-10-24 · Progress — `@event` is live: the sign-in form's `@submit.prevent="submit"` validates, sets `submitting` and shows the server alert on failure.
- 2026-10-24 · Progress — `{{ }}`, `:attr` and `m-if` chains are live. In the sign-in page, the form's `is-submitting` class and `aria-busy` follow `submitting`, and the server alert appears only when `serverError` is set.
- 2026-10-23 · Progress — `App.ts`'s arrow function and function expression examples parse. Its two unquoted values (`role=alert`, `@submit.prevent=submit`) are now errors by design; with them quoted, `App.ts` parses completely and the app mounts with every component.
- **2026-10-23 · Milestone** — `App.ts`, `TextField`, `Button` and `AppLogo` all parse, and the app mounts with all three components rendered.
- **2026-10-23 · Milestone** — `mana-project/src/App.ts` parses completely: every directive value and interpolation becomes a script tree.

---

## Framework problems

Each problem's question, its status, and — once decided — the decision in one line, linking to its [log](decisions.md) entry.

### Core runtime (R)
| ID | Problem | Status | Decision | Surfaced by |
|---|---|---|---|---|
| R1 | What is a component definition, and what happens to it between `createApp()` and something on screen — what does `mount()` actually do? | Decided | A plain object whose `setup()` returns its template's bindings; each use is an instance. `mount()` resolves the target, falls back to its HTML as the template, renders and marks it. [log](decisions.md#r1--component-definition-and-mounting) | Auth |
| R2 | How is a template written and turned into DOM with no build step? | Decided | Vue-style HTML with `m-` directives, read by Mana's own parser into a cached tree, which the runtime walks to build entities. [log](decisions.md#r2--templates-to-dom) | Auth |
| R3 | How does a change in state reach the DOM — what re-runs, and how much of the page is touched? | Decided, closed 2026-11-03, revised the same day | Fine-grained: each text, attribute, branch and row binding is its own effect, so a change touches only what read it (no virtual DOM). The core: signals tracked both ways, versioned, lazy computed values, synchronous effects run in the order they were made (a list before its rows), `batch()` (around every handler), scopes that own effects. [log](decisions.md#r3-partial--the-reactivity-core) | Auth |
| R4 | How are text and attributes bound to state (a button label that changes while submitting, `aria-invalid`, `disabled`)? | Decided | `{{ }}` and `:attr` stay live; `class` and `style` merge; on a component tag, declared props are props (C2) and the rest falls through (C10). [log](decisions.md#r4--attribute-bindings) | Auth |
| R5 | How are DOM events wired to component code (form submit, show/hide password)? | Decided | `@event` runs an expression or statements, with Vue's modifiers (C8); listeners go with their element. [log](decisions.md#r5--event-handling) | Auth |
| R6 | How does a template show or hide a branch? What may sit between an `m-if` and its `m-else` — whitespace, comments? | Decided | `m-if`/`m-else-if`/`m-else`, grouped by the parser into one conditional node; only whitespace and comments between branches. [log](decisions.md#r6--conditional-rendering) | Auth |
| R7 | How does a template repeat content for a list (the error list in a toast)? | Decided | `m-for` over arrays, Maps, Sets, iterables, numbers and objects, with keys; reactive arrays, Maps and Sets. [log](decisions.md#r7--lists) | Auth |
| R8 | How do native inputs stay in sync with state? | Decided | `m-model` on inputs, textareas and selects, per control type, with `.trim`/`.number`. [log](decisions.md#r8--native-form-controls) | Auth |
| R9 | When a component or branch goes away, what cleans up its effects and listeners? | Decided | Scopes own and dispose effects; `m-if` branches and `m-for` rows have their own; listeners go with an `AbortController` per element. See R3, R6, R7. [log](decisions.md#r3-partial--the-reactivity-core) | Auth |
| R10 | How are template expressions understood and evaluated — handed to `new Function`, or parsed into a tree first? Which syntax: JavaScript only, or TypeScript too? `m-for`'s `item in list` isn't a JavaScript expression at all. | Decided | Parsed into a tree and evaluated by walking it (no `new Function`, so CSP-safe); a JavaScript subset. [log](decisions.md#r10--template-expressions) | Auth |
| R11 | Should attribute values and text in templates decode HTML entities (`&quot;`, `&amp;`, `&lt;`)? Today they stay literal, so `:style="'url(&quot;…&quot;)'"` keeps the `&quot;`. | Decided and built 2026-11-03 | Yes, as Vue does and by the browser's own parser: text and interpolations as text, attribute, prop and directive values as an attribute's value (before the expression is parsed). [log](decisions.md#r11--html-entities-in-templates) | Framework (found 2026-10-26) |
| R12 | How does a page load the data it shows — where does the request start, what shows while it's in flight or after it fails, and what happens to an answer that arrives after the page has gone? (Orchestration beyond that is userland's.) | Decided 2026-10-31 | `resource()`: reactive `data`, `loading`, `error` and `reload()`; refetches when what it reads changes; late answers are ignored. [log](decisions.md#r12--loading-a-pages-data) | Dashboard |
| R13 | How does a template render SVG (charts, icons)? Its elements have to be created in the SVG namespace. | Decided 2026-10-31, revised 2026-11-01 | `<svg>` and the SVG 2 elements inside it in the SVG namespace; `<foreignObject>` switches back to HTML. [log](decisions.md#r13--svg) | Dashboard |
| R14 | Does a component need lifecycle hooks (after it's mounted, before it goes) — for timers, measuring the DOM, or cleaning up something that isn't an effect? | Decided 2026-10-31 | `onMounted()` and `onUnmounted()`, called in `setup()`. [log](decisions.md#r14--lifecycle-hooks) | Dashboard |
| R15 | How does code react to one particular change — the route, a prop, a field — without tracking what its reaction reads? Until now that was `effect()` plus `untrack()` by hand, or a value read only to subscribe (`void route.path`). Is there a `watch(source, callback)`, what can it watch, does the callback get the old value, run at once, return a stop function, go deep? And is `effect` the name components use, or `watchEffect`? | Decided and built 2026-11-02 | `watch(source, callback, { immediate, deep, once })` beside `effect()`: a getter, a ref, a computed value or a list of them; the callback gets the new value, the old one and `onCleanup()`; it returns a stop function and stops with its scope. [log](decisions.md#r15--watching-a-change) | Accounts, Transactions |
| R16 | Which more of JavaScript do template expressions and body code need? R10 left out loops, `try`/`catch`, `throw`, destructuring, spread, template literals, `new` and `++`/`--`. | Decided and built 2026-11-03 | All of them, in three steps: template literals, `++`/`--`, `new` and spread; destructuring (in `let`/`const`, parameters and `m-for` aliases); loops, `try`/`catch`/`finally` and `throw`. [log](decisions.md#r16--more-of-javascript) | Framework (R10) |

### Components and app structure (C)
| ID | Problem | Status | Decision | Surfaced by |
|---|---|---|---|---|
| C1 | How does the runtime tell a component tag apart from a native element? | Decided | Artefacts first, then native elements, then components (local, then app-wide); PascalCase and kebab-case both find a component; an unregistered tag renders as an element. [log](decisions.md#c1-partial--lookup-order) | Auth |
| C2 | How does a component declare and receive data from its parent? | Decided | `props` in Vue's object form, typed by `defineComponent()`; live `:prop` bindings. [log](decisions.md#c2--props) | Auth |
| C3 | How does a component communicate upward to its parent? | Decided | `emits` and `emit()`; `@event` on its tag listens. [log](decisions.md#c3--component-events) | Auth |
| C4 | Should two-way binding work on custom components — and if so, by what mechanism? | Decided | A linked prop: `m-model` fills `modelValue` (or a named prop), which the child can write. [log](decisions.md#c4--m-model-on-components) | Auth |
| C5 | How do views get navigated between? How are routes restricted by auth state? | Decided | A router in Mana's core: History API, `<RouterView>`/`<RouterLink>`, guards, and Laravel-style routes with names and named middleware (2026-11-01). [log](decisions.md#c5--c6--routing-step-1-provideinject-and-dynamic-components) | Auth |
| C6 | How is state that many components need (the current user) made available without threading it through every layer? | Decided | `provide()`/`inject()` with typed keys; stores (`defineStore`, `createStores()`); an app event bus. [log](decisions.md#c6--stores-step-1) | Auth |
| C7 | How does content render outside its component's position in the DOM (modals, toasts)? | Decided 2026-10-29 | `<Teleport to>`, an artefact. [log](decisions.md#c7--teleport) | Auth |
| C8 | Do event modifiers (`.prevent`, `.stop`, …) belong in the framework, or in component code? | Decided | In the framework, described by `m-on`'s definition: Vue's event, key, system-key and mouse modifiers. See R5 and the loose ends. [log](decisions.md#r5--event-handling) | Auth |
| C9 | How does a parent pass markup into a component (a field whose label row carries a "Forgot password?" link)? | Decided | Slots: `<Slot>`, named slots filled by `<Template #name>`, slot props. [log](decisions.md#c9--slots) | Auth |
| C10 | What happens to attributes passed to a component that it doesn't declare (`id`, `autocomplete`, `aria-*`)? | Decided | Vue's fallthrough: they land on the single root; `class` and `style` merge; `inheritAttrs: false` turns it off. [log](decisions.md#c10--attribute-fallthrough) | Auth |
| C11 | How do pages share a layout? Does the router need nested routes, and how does navigation mark the current section (`/accounts/42` under Accounts)? | Decided 2026-10-31 | Nested routes (`children`, a nested `<RouterView>`); links active by path prefix. [log](decisions.md#c11--nested-routes-and-the-current-section) | Dashboard |
| C12 | How does a prop declare a specific object or array type (a chart's series, a table's rows), so `setup()` gets it typed, without a cast? Today `type: Array` gives `unknown[]`; Vue's `type: Array as PropType<Series[]>` is a cast. (The dashboard's chart is drawn in the page's own template meanwhile.) | Decided and built 2026-11-02 | A type guard: `validator: isSeriesList` types the prop as what it guards, `items: isSeries` as a read-only array of them; a value it turns down warns and is passed anyway, like a wrong type. [log](decisions.md#c12--typed-object-and-array-props) | Dashboard |
| C13 | As pages multiply, should a page's code load only when it's first visited? Where does lazy loading work — routes only, or any component — and what shows while it downloads, or if it fails? | Decided 2026-11-01 | Route records take a loader; the router loads it while navigating, after guards and middleware, keeping the current page until it's there; failures go to `router.onError()`. [log](decisions.md#c13--lazy-route-components) | Ledger (more pages) |
| C14 | How does a page keep its state across navigation (the dashboard resets when you come back)? Which pages are kept, how many, and what does a kept page do while it's hidden? | Decided and built 2026-11-01 | `<RouterView keep-alive="dashboard, /settings*" :max="5">` picks pages by route name or path, as Laravel's `routeIs()`/`is()` do; `<KeepAlive include exclude max>` keeps what a `<Component :is>` directly inside it switches between; kept pages keep running, with `onActivated()`/`onDeactivated()`. [log](decisions.md#c14--keeping-a-page-alive) | Dashboard |
| C15 | How does a page show a dialog over itself (adding or editing an account, G4)? Focus kept inside while it's open, Escape and a close button to dismiss it, focus returned to what opened it, the page behind it inert: the native `<dialog>` with `showModal()`, a component, or both? | Decided and built 2026-11-02 | The native `<dialog>`, opened and closed with `m-model` (`<dialog m-model="editing">`: true calls `showModal()`, the browser closing it sets the model false); dismissal per dialog with the standard `closedby` attribute, filled in where the browser lacks it (Safari). [log](decisions.md#c15--dialogs) | Accounts |
| C16 | How does a page offer a searchable picker — a line's account in a journal entry (T2): type a name or code, choose from the matches grouped by type, all by keyboard too? A component in Mana's core, or Ledger's own on top of something smaller? How does it follow the ARIA combobox pattern (a listbox, the active option, announcements), and where does its list show — under the field, inside a scrolling table? | Decided and built 2026-11-02 | Ledger's own `AccountPicker`, built with what Mana has (as Vue ships no combobox): the ARIA combobox pattern — focus stays in the field, a listbox with groups, arrow keys move the active option, Enter picks, Escape closes; its list teleported to `<body>` and placed over the field by measuring it (which surfaced C17); text that matches nothing reverts on leaving. [log](decisions.md#c16--a-searchable-picker) | Transactions |
| C17 | How does component code reach an element in its own template — to measure the picker's field, focus it, scroll an option into view — or a child component's instance? | Decided and built 2026-11-02 | Both of Vue's ways: `ref="name"` fills a ref setup() returns, and `useTemplateRef("name")` (optionally typed: `useTemplateRef("field", HTMLInputElement)`) needs none; inside `m-for` a list. On a component's tag, its public instance — what setup() returns, or what it passes to `expose()`. [log](decisions.md#c17--template-refs) | Transactions (C16) |
| C18 | How does a page stop someone leaving with unsaved changes (S4: Settings' forms, and the journal and account forms)? A leave guard for the page that's showing, like Vue Router's `onBeforeRouteLeave()` — what can it do (cancel, ask and then go on), and does it cover leaving the app, reloading or closing the tab (`beforeunload`)? | Decided and built 2026-11-03 | Vue Router's `onBeforeRouteLeave()` and `onBeforeRouteUpdate()`, called in setup() by a page or anything inside it: false stays, true goes, a route redirects, a promise waits (for a dialog); the back button too. Reloading or closing the tab stays Ledger's (a composable adding `beforeunload`). [log](decisions.md#c18--leaving-a-page) | Settings |
| C19 | When what the whole signed-in app works in changes without signing out — switching organization (S12) — how do stores start afresh and kept-alive pages (C14) get dropped, so nothing from the last organization shows? | Decided and built 2026-11-03 | `:key` on any element or component, as in Vue: a new key rebuilds it from scratch, so `<RouterView keep-alive :key="organization.id">` drops the last organization's pages. Stores reload by themselves: what belongs to an organization loads through `resource()` reading its id (R12), and anything else is cleared with `$reset()`. [log](decisions.md#c19--starting-afresh-with-key) | Settings |

### Testing (Q)
The suites that check Mana and Ledger, until now kept outside the repos and run by hand.

| ID | Problem | Status | Decision |
|---|---|---|---|
| Q1 | What runs the tests? | Decided 2026-11-07 | Node's own `node:test` and `node:assert` — no packages: `node --test`, `--watch`, a test by name, a diff when an assertion fails. [log](decisions.md#q1q7--tests-in-the-repos) |
| Q2 | Where does the DOM come from? | Decided 2026-11-07 | jsdom, a dev dependency (as TypeScript and Vite are): nothing of it ships. |
| Q3 | Where do the suites live? | Decided 2026-11-07, built 2026-11-08 | In the repo whose code they check: `mana-framework/tests/` (against the build, so `npm test` builds first) and `mana-project/tests/`; each repo's `npm test` runs its own. |
| Q4 | What do the suites share? | Decided 2026-11-07, revised 2026-11-08 | Helpers in each repo's `tests/support/`: `check()`, and `useDom()`, which makes a suite's DOM from its own markup and URL (they differ, so one setup for all can't). Ledger's `@/` paths are taught to Node by a file loaded with `node --import`. |
| Q5 | What are the tests written in? | Decided 2026-11-07, revised 2026-11-08 | JavaScript for now (`*.test.mjs`), as they were written; TypeScript (`*.test.ts`, type-checked) is the aim, a suite at a time. |
| Q6 | Are there real-browser checks? | Decided 2026-11-07 | Not yet: Playwright is a large dependency, and jsdom covers the logic; a real browser is checked by hand. |
| Q7 | Who moves the 69 suites over? | Decided 2026-11-07, revised 2026-11-08 | Claude, all of them, for now. |

### Out of framework scope
Left to userland or the ecosystem, matching how Vue itself handles these — worth re-questioning too if any of these turns out to need more thought:
- Form validation libraries
- i18n
- PDF/print output
- Async data-loading orchestration

---

## App modules

### Auth — login & register (A)
**Status (2026-10-29):** all the auth pages are built in `mana-project`, following the wireframe: Sign in, Create account (name, email, organization, password with confirmation, required terms checkbox; registering creates the organization and signs in), Forgot password, Set a new password (`/reset-password?token=…`), placeholder Terms and Privacy pages, and the post-sign-in landing (name and organization in the top bar, Sign out). Pages live in `src/views/`, routes and the guard in `src/router/`, the session in `src/stores/session.ts` (persisted per tab), app events in `src/shared/events.ts`, and a stubbed API in `src/api/stub.ts` (`ApiError` carries the field an answer is about). Signed-in pages share `components/AppLayout.ts` (top bar, then the email confirmation banner, then the page); the banner (`VerifyBanner`) offers Resend link and × (hidden until the next sign-in), and `/verify-email?token=…` confirms (A2). Field errors show under their fields; other rejections are toasts (`stores/toasts.ts`, `components/ToastHost.ts`, rendered into `<body>` through `<Teleport>`), cleared on navigation (A4).

**Wireframe:** [`wireframe/ledger-auth-wireframe.html`](../wireframe/ledger-auth-wireframe.html) — sign in, create account and the post-sign-in landing, with controls for each state (empty, filled, field errors, server error, submitting) and the open questions annotated on screen.

**What it needs to do:**
- **Login** — collect credentials, succeed into the app, fail with something the user can act on
- **Register** — collect enough to create an account, succeed into the app
- **Sign out** — leave the app from the landing screen

**Problems:**

| ID | Problem | Status | Decision |
|---|---|---|---|
| A1 | Does registering create a new organization, join an existing one, or something else — and does that even belong in this module's first version? | Decided 2026-10-29 | A new organization, owned by the person registering; joining by invite comes later. |
| A2 | Does an unverified email restrict anything, or is verification orthogonal to access? If a banner shows, where does it live and how is it dismissed? | Decided 2026-10-29 | It restricts nothing. A banner under the top bar on every signed-in page asks to confirm, with Resend link; × hides it until the next sign-in, and confirming removes it. The emailed link leads to /verify-email?token=… (open to anyone). |
| A3 | Where do form fields live — one-off markup, or a reusable component that owns its label, value and error? (If reusable: see C2–C4.) | Decided | A reusable `TextField` component that owns its label, input, hint and error, filled through `m-model` (C2–C4), with an `action` slot in its label row (C9). |
| A4 | Where do errors go — inline, a toast, or both — and where does a server rejection (wrong credentials, email already taken) belong? Does the answer depend on whether C7 exists yet? | Decided 2026-10-29 | Field errors under their fields (a server rejection about one field goes on it); anything else is a toast, with a way on when there is one. |
| A5 | Is "Forgot password?" part of the first version? If so, it brings at least one more screen. | Decided 2026-10-29 | Yes: /forgot-password (asks for an email, never says whether it has an account) and /reset-password?token=… (new password and confirmation). |
| A6 | Is a password confirmation field needed, or is show/hide enough? Who enforces password rules: the page, the server, or both? | Decided 2026-10-29 | A confirmation field; the page checks (filled, at least 8 characters, matching) and the server has the final say. |
| A7 | Does a product that will be sold need terms and privacy consent before an account exists? | Decided 2026-10-29 | A required "I agree to the Terms of Service and the Privacy Policy" checkbox (placeholder pages at /terms and /privacy). |
| A8 | After sign-in, who holds the current user, what reads it (navigation, guards, API calls), and what is allowed to change it? (See C6.) | Decided | App-level state: a session provided on the app; pages and the guard read its read-only `user`; only `signIn()`/`signOut()` change it. |

A working login/register flow also can't avoid R1–R10, C1–C6 and C9–C10.

### Dashboard (D)
**Status:** Done on a stub API (2026-11-01): D1–D10 decided and built, with R12–R14 and C11 in the framework. Real figures wait for the Accounts and Transactions modules; the sidebar's other sections, New journal entry and each entry's page are placeholders until then.

**Wireframe:** [`wireframe/ledger-dashboard-wireframe.html`](../wireframe/ledger-dashboard-wireframe.html) — the signed-in shell with navigation (sidebar or tabs), and the dashboard with data, for a new organization, loading, and failed to load; no open questions left on it.

**As built:** see [Dashboard — as built](decisions.md#dashboard--as-built).

**What it needs to do:**
- **Show where the business stands** at a glance, for a period the user picks
- **Lead to the other modules** (Accounts, Transactions, Reports, Settings), and to the most common action
- **Show what happened lately**
- **Guide a new organization** that has nothing to show yet

**Problems:**

| ID | Problem | Status | Decision |
|---|---|---|---|
| D1 | How does the signed-in app navigate between modules — a sidebar or tabs across the top, and how does it fold on a phone? Which modules are in the first version? | Decided 2026-10-31 | A left sidebar; on a phone, a Menu button in the top bar opens it as a drawer. Modules: Dashboard, Accounts, Transactions, Reports, Settings. |
| D2 | Which periods can be picked, and which is the default? Does the organization's fiscal year decide where "this year" starts? Is a custom range needed? | Decided | This month (default), this quarter, this year, following the organization's fiscal year (Settings, January by default); custom ranges belong in Reports. |
| D3 | Which shortcuts belong on the dashboard (a new journal entry, a new account, …)? | Decided | New journal entry only. |
| D4 | Which key figures come first, and how is each worked out from the chart of accounts (which accounts count as cash and bank, income, expenses)? Compared with what — the previous period, the same period last year, or nothing? | Decided | Cash and bank, income, expenses, net profit for the period, worked out from account types, each compared with the previous period of the same length. |
| D5 | One currency per organization? Where is it chosen, and how are amounts written (symbol, negatives, rounding)? | Decided | Several currencies: the organization's base currency is chosen at sign-up (a Currency field on Create account, GH₵ by default) and can't change once there are transactions; an entry in another currency records the rate used (prefilled with the last one). The dashboard shows the base currency. |
| D6 | Is a chart part of the first version? Which one, over how long? | Decided | Income and expenses by month, last six months, as bars (needs R13). |
| D7 | Receivables and payables need invoices and bills: is invoicing part of Ledger, or does it only record journal entries? | Decided | Journal entries first; the Owed card shows the Accounts receivable and Accounts payable balances. Invoices and bills are a later module. |
| D8 | Which recent activity shows — whose, how much, what a row shows (one amount, or debits and credits), and where a click leads? | Decided | The five latest journal entries, anyone's: date, reference, description, account, amount; a row opens the entry; View all goes to Transactions. |
| D9 | What does a new organization with no accounts or transactions see? Is the chart of accounts started from a template? Which first steps, and do they go away once done? | Decided | The chart of accounts starts from a small-business template; the dashboard shows a checklist (confirm email, review the chart of accounts, record the first transaction) until it's done. |
| D10 | While figures load, and if loading fails: placeholders, a spinner, a message in place, or a toast (A4)? Does it retry by itself? | Decided | Placeholders shaped like the cards while loading; on failure, a message in place of the figures with Try again (no automatic retry). |

A working dashboard also depends on the Accounts and Transactions modules (for its figures), and surfaces R12–R14 and C11.

### Accounts — the chart of accounts (G)
**Status:** Done on a stub API (2026-11-02): G1–G10 decided and built, in five steps, with C15 (dialogs) in the framework. An account's entries and the opening balance entry (G6) wait for Transactions. The dashboard already leans on it: its figures are worked out from account types (D4), its checklist asks a new organization to review a chart of accounts started from a template (D9), and its sidebar links to `/accounts` (a placeholder today).

**Wireframe:** [`wireframe/ledger-accounts-wireframe.html`](../wireframe/ledger-accounts-wireframe.html) — the accounts list (with the review banner, search and Show archived), the New and Edit account pages (fields locked once an account has transactions, a system account's notice; pages since 2026-11-02, laid out like the journal form), the archive or delete confirmation (a dialog, from the account's page), and an account's page; no open questions left on it.

**What it needs to do:**
- **List the organization's accounts** — what each is for, and where it stands
- **Add, change and retire accounts** without breaking the books
- **Start a new organization off** with a usable chart of accounts
- **Show one account** — its balance and what moved it

**Problems:**

| ID | Problem | Status | Decision |
|---|---|---|---|
| G1 | Which account types are there, and do they have sub-types (cash and bank, receivables, inventory, fixed assets, payables, …)? Are they a fixed list, or can an organization add its own? The dashboard's figures depend on them (D4). | Decided 2026-11-01 | Five types — Asset, Liability, Equity, Income, Expense — each with a fixed list of sub-types: Asset (cash and bank, receivables, inventory, fixed assets, other), Liability (payables, credit card, tax, loans, other), Equity (owner's equity, retained earnings, other), Income (operating, other), Expense (cost of sales, operating, other). The dashboard's cash and bank is that sub-type; its income and expenses are the types (D4). |
| G2 | Do accounts have codes (1000, 4010), and are they required, optional or absent? If there are codes, is there a numbering scheme, and does Ledger suggest the next one? | Decided 2026-11-01 | Optional codes, unique when given. The template's are numbered by type (1xxx assets, 2xxx liabilities, 3xxx equity, 4xxx income, 5xxx–6xxx expenses), and Ledger suggests the next free code in the type. |
| G3 | Is the chart a flat list (grouped by type), or can accounts have sub-accounts? | Decided 2026-11-01 | Flat, one level: the list groups by type and orders by sub-type. Sub-accounts may come later. |
| G4 | Where are accounts added and changed: their own pages (`/accounts/new`, `/accounts/{id}/edit`) or a dialog over the list? Which fields, and which can still change once an account has transactions (its type)? | Decided 2026-11-01, revised 2026-11-02 | Their own pages, `/accounts/new` and `/accounts/{id}/edit`, laid out and worded like the journal form in Transactions — a full-width card with its fields in a grid, "Edit <name>", Save account or Save changes, Archive and Delete only on the account's page (at first a dialog over the list, which surfaced C15; changed so the two modules work alike): type, sub-type, name, code, currency (assets and liabilities), description. Once an account has transactions, only its name, code and description can change. |
| G5 | What happens to an account that's no longer wanted: deleted, or archived (hidden, kept for history)? What about one with transactions? Are some accounts the system's own (Accounts receivable and payable, retained earnings), protected from both? | Decided 2026-11-01 | An account without transactions can be deleted; one with transactions can only be archived — hidden from the list (a Show archived toggle) and from pickers, kept in history and reports, restorable. Accounts receivable, Accounts payable, Retained earnings and Opening balance equity are the system's own: they can be renamed, never archived or deleted. |
| G6 | How are opening balances entered for an organization that isn't starting from zero: per account here, or as an opening journal entry in Transactions? | Decided 2026-11-01 | One opening journal entry in Transactions, dated the day the books start, balanced against Opening balance equity; it waits for Transactions. |
| G7 | Can an account be in a currency other than the base one (a US dollar bank account, D5)? | Decided 2026-11-01 | Asset and liability accounts may have their own currency, fixed once used; income, expense and equity accounts are in the base currency. A balance in another currency also shows in the base currency, at the latest rate (D5). |
| G8 | What does the list show (code, name, type, balance as of today?), and can it be searched or filtered? How are balances signed — each by its type's normal side (a liability's credit balance shown as positive), or debits positive? | Decided 2026-11-01 | Grouped by type, ordered by sub-type then code; columns Code, Name, Sub-type and Balance (today, in the account's currency, plus the base currency where it differs). Each balance is positive on its type's normal side. A search box filters by name or code; Show archived brings archived accounts back into the list. |
| G9 | What does one account's page show — its balance and the entries that moved it — and is it part of the first version, given it needs Transactions? | Decided 2026-11-01 | Yes: `/accounts/{id}` shows the account's details and balance, with Edit and Archive; its entries, with a running balance, are a placeholder until Transactions. A row in the list opens it. |
| G10 | Which accounts does the small-business template (D9) start with, and what makes the checklist's "Review your chart of accounts" step done? | Decided 2026-11-01 | About 25 accounts: cash on hand, a bank account, mobile money, receivables, inventory, equipment, payables, VAT payable, a loan, owner's equity, retained earnings, opening balance equity, sales, service and other income, cost of goods sold, and everyday expenses. While the checklist step is open, a banner on the list explains the template and offers Done reviewing, which ticks the step off. |

### Transactions — journal entries (T)
**Status:** Done on a stub API (2026-11-02): T1–T12 decided and built, in six steps, with C16 (the account picker) and C17 (template refs) in the framework. The dashboard, Accounts and Transactions all work from the stub's entries.

**Wireframe:** [`wireframe/ledger-transactions-wireframe.html`](../wireframe/ledger-transactions-wireframe.html) — the list (filters in the URL, pages; filtered, no matches, none yet, loading and error states), an entry's page (plain, and with a line in dollars), the journal form (new and edit, the account picker open, unbalanced and balanced, a foreign-currency line with its rate, a future date, stacked lines on a phone), the delete confirmation, opening balances, and an account's entries with a running balance. It fills in what Accounts and the dashboard leave as placeholders: an account's entries (G9), the opening balance entry (G6), New journal entry and each entry's page (D8).

**What it needs to do:**
- **Record what happened** — every movement of money as a balanced journal entry
- **Find and read entries** — the list, one entry, one account's entries
- **Start the books** from where an organization already stands
- **Keep the books trustworthy** — what can change after an entry is saved, and who did what

**Problems:**

| ID | Problem | Status | Decision |
|---|---|---|---|
| T1 | What makes up a journal entry: date, reference (numbered automatically, `JE-0142`, or typed), description, and two or more lines (account, debit or credit, an optional memo)? Is there also a simpler money in / money out form for everyday entries, or only the journal form? | Decided 2026-11-02 | The journal form only: date, a reference numbered for you (`JE-0143`, editable), description, and two or more lines — account, debit or credit, an optional memo. A quicker money in / money out form may come later, on top of it. |
| T2 | Where is an entry recorded — a page (`/transactions/new`, which the dashboard links to) or a dialog? How are lines added and removed, how are the totals and the difference shown, and what stops an entry that doesn't balance? How is an account picked: searching by name or code, archived ones left out (G5)? | Decided 2026-11-02 | Its own page, `/transactions/new` (editing at `/transactions/{id}/edit`): lines added and removed freely, the totals and the difference shown as you type, Save refused until it balances. An account is picked with a searchable picker — by name or code, grouped by type, archived accounts left out (a new framework problem, C16). |
| T3 | How are amounts typed ("1,250.50"), checked and kept (minor units, as now)? Is each line a debit or a credit, never both, never negative? | Decided 2026-11-02 | Debit and Credit columns; typing in one clears the other. Amounts are read leniently (commas, spaces: "1,250.50") and kept in minor units; zero and negatives are refused. |
| T4 | A line on an account in another currency (D5, G7): it records a rate, prefilled with the last one used. Does the entry balance in the base currency? Can one entry mix currencies? | Decided 2026-11-02 | An entry may have lines on accounts in one other currency: it records one rate, prefilled with the last used, shows those lines in both currencies, and must balance in the base currency. |
| T5 | Once an entry is saved, can it be edited or deleted, or only reversed by another entry? Is there a draft state? What history is kept — who recorded it and when, who changed it? | Decided 2026-11-02 | Anyone can edit or delete a saved entry; Ledger keeps who recorded it and when, and who last changed it and when. Locking closed periods (T10) comes later. |
| T6 | What does the list at `/transactions` show, and how is it filtered (date range, account, search)? How are many entries handled — pages or "load more" — and do the filters live in the URL's query? | Decided 2026-11-02 | Date, reference, description, accounts and amount, newest first; filters for a date range, an account and a search, and the page, all in the URL's query (`?from=…&account=…&page=2`), so a filtered list can be bookmarked and survives back and forward. 25 per page. |
| T7 | What does an entry's page (`/transactions/{id}`) show — its lines and totals, who recorded it, links to each account — and which actions does it offer (from T5)? | Decided 2026-11-02 | Date, reference, description; the lines (account linked, debit, credit, memo) with their totals; who recorded and last changed it, and when; Edit and Delete. |
| T8 | An account's entries, in place of the placeholder on its page (G9): with a running balance; the same date range and paging as the list? | Decided 2026-11-02 | Date, reference, description, debit, credit and running balance, newest first, with the list's date range and pages. |
| T9 | The opening balance entry (G6): dated the day the books start, balanced against Opening balance equity. A form listing the balance-sheet accounts? Only one per organization? Reached from the dashboard checklist, or Accounts? | Decided 2026-11-02 | A page of its own listing the balance-sheet accounts, a balance field each, as of the day the books start; it saves one opening entry against Opening balance equity, and reopens to correct it. A step on the dashboard checklist links to it. Amended 2026-11-03 (K6): a Receivables or Payables account's balance is split by contact. |
| T10 | Which dates may an entry have — today by default; in the future; before the books start? Can a period be locked once it's closed, now or later? | Decided 2026-11-02 | Today by default. Future dates are allowed, with a note; dates before the books start (the opening entry's date) aren't. Locking closed periods comes later. |
| T11 | Which of attachments (receipts), recurring entries and importing a bank statement are in the first version, and which wait? | Decided 2026-11-02 | None in the first version: attachments, recurring entries and bank statement import wait. |
| T12 | The stub's balances become sums of its entries, so recording one moves the dashboard and account balances (they're fixed numbers today)? | Decided 2026-11-02 | Yes: the stub keeps sample entries for the session, and balances, the dashboard's figures and its chart are worked out from them, so recording an entry moves them everywhere. |

It surfaces C16 (a searchable picker). It will also test lines added and removed inside `m-for` with `m-model`, and filters and pages kept in the URL's query (C5's router).

### Settings (S)
**Status:** Done on a stub API (2026-11-03): S1–S16 decided and built, in four steps — the stub's organizations and people with the switcher and New organization; Settings' sections with Profile, Organization and Books; Members, inviting and accepting; and roles, the lock date, references and unsaved changes across the rest of Ledger — with C18 (leave guards) and C19 (`:key`) in the framework.

**Wireframe:** [`wireframe/ledger-settings-wireframe.html`](../wireframe/ledger-settings-wireframe.html) — Settings' sections as sub-items of Settings in the sidebar; Profile with a pending email change and your organizations; Organization with the base currency locked; Books; Members by role, with invitations waiting; inviting someone; accepting an invitation (signed in, signed out, someone else's, expired); the organization switcher and a new organization; "You don't have access"; and the unsaved-changes, remove and transfer-ownership confirmations.

**What it needs to do:**
- **Keep you current** — your name, email and password
- **Describe the organization** — its name, base currency and fiscal year
- **Keep the books in order** — how entries are numbered, and which periods are closed
- **Share the books** — invite people with a role, and run several organizations from one account

**Problems:**

| ID | Problem | Status | Decision |
|---|---|---|---|
| S1 | How is Settings laid out: one page with sections, tabs, or a page per section? | Decided 2026-11-03, revised the same day | A page per section, as nested routes: `/settings/profile`, `/organization`, `/books`, `/members`, each headed by its name. They're sub-items of Settings in the main sidebar, unfolded while a settings page shows (no menu of their own); `/settings` opens Profile. On a phone they're in the drawer with everything else. |
| S2 | Which sections are in the first version? | Decided 2026-11-03 | Profile, Organization, Books and Members. Deleting an organization, address and tax details (for invoices), and two-step sign-in wait. |
| S3 | How does changing your email work, given that an unconfirmed email restricts nothing (A2)? | Decided 2026-11-03 | The new address is confirmed first: a link goes to it, and the email changes once it's opened; until then the old one still signs in. Profile shows the pending change, with Resend and Cancel. |
| S4 | What happens on leaving a form with unsaved changes (Settings, and the journal and account forms)? | Decided 2026-11-03 | Ledger asks before leaving: a confirmation within the app, and the browser's own prompt on reload or closing the tab. Needs C18. |
| S5 | Which roles can a member of an organization have? | Decided 2026-11-03 | Owner (everything, and the only one who transfers ownership), Admin (everything else, settings and members included), Accountant (records and edits accounts and entries) and Viewer (reads everything, changes nothing). |
| S6 | Someone with an account (and their own organization, A1) is invited to another: can they belong to both? | Decided 2026-11-03 | Yes: accepting adds the organization to the account, with its own role for you; the switcher changes which one you're in (S12). |
| S7 | Is there a lock date for closed periods (T10 left it for later)? | Decided 2026-11-03 | Yes: nobody records, edits or deletes an entry dated on or before it, and the journal form says why. Only the owner and admins move it, which also reopens a period. |
| S8 | How much of journal reference numbering (`JE-0143`, T1) is configurable? | Decided 2026-11-03 | The prefix and the next number; Ledger still suggests the next one, and numbers already used stay. |
| S9 | How does someone join an organization? | Decided 2026-11-03 | By invitation: the owner or an admin invites an email with a role; the link (`/invite?token=…`, 7 days) asks someone signed out to sign in or create an account (that email), and someone signed in to accept or decline. Members lists invitations waiting, with Resend and Revoke. |
| S10 | Which ways of managing members come first? | Decided 2026-11-03 | All four: changing a role and removing someone (the owner and admins; never the owner, and admins don't change or remove other admins), leaving an organization (anyone but its owner, from Profile), and transferring ownership (the owner, to an admin, who becomes the owner while the old owner becomes an admin). |
| S11 | How does Ledger treat what your role can't do? | Decided 2026-11-03 | It isn't shown: buttons and links your role can't use are left out, and their pages answer "You don't have access" through route middleware (C5's named middleware, `role:owner,admin`). The API refuses too. |
| S12 | Where does switching organization live, and can someone signed in start another? | Decided 2026-11-03 | The organization's name in the top bar opens a menu: your organizations with your role in each, then New organization (a page: name and base currency, starting from the template). Switching goes to that organization's dashboard. Needs C19. |
| S13 | What does Profile hold? | Decided 2026-11-03 | Name; email (S3); password, with the current one, a new one and its confirmation, checked as on sign-up (A6); and your organizations, with Leave (S10). |
| S14 | What does Organization hold, and who sees it? | Decided 2026-11-03 | Name, base currency (locked once there are transactions, D5) and the month the fiscal year starts (D2), for the owner and admins. |
| S15 | How do settings save, and what follows a save? | Decided 2026-11-03 | Each form has its own Save changes, on once something changes; "Saved." shows on the page (Ledger's toasts are for errors). A save updates the session, so the top bar and the dashboard's periods follow: A8's session gains `update()`. |
| S16 | What does the stub API do? | Decided 2026-11-03 | The sample organization has an owner, an admin, an accountant and a viewer, and an invitation waiting; you also belong to a second organization as an accountant. Settings, members and invitations are kept for the session, and an invitation link can be opened to try accepting it. |

It surfaces C18 (a page's leave guard) and C19 (switching organization). It will also test nested routes with a sub-nav (C11), route middleware by role (C5), and the session changing while signed in (A8).

### Contacts (K)
**Status:** Done on a stub API (2026-11-03): K1–K6 decided and built as Reports' step 1; surfaced by Reports' aged receivables and payables (P1, P13).

**Wireframe:** [`wireframe/ledger-reports-wireframe.html`](../wireframe/ledger-reports-wireframe.html) — the contacts list, a contact's page, New and Edit, and a journal line naming a contact with its due date.

**What it needs to do:**
- **Know who the organization deals with** — its customers and suppliers
- **Say who owes what, and by when** — on the lines that put money on Receivables and Payables

**Problems:**

| ID | Problem | Status | Decision |
|---|---|---|---|
| K1 | What does a contact hold? | Decided 2026-11-03, amended 2026-11-08 | Name, kind (customer, supplier or both), email, phone, payment terms in days (30 by default) and notes; and, for invoices, an address and a TIN (I9). |
| K2 | Where do contacts live, and who manages them? | Decided 2026-11-03 | A Contacts module, its own sidebar item between Transactions and Reports: the list (search, a kind filter, what each owes or is owed), a contact's page (that balance, its ageing, its lines) and New and Edit pages, like the account's (G4). Anyone who records (S11) manages them; a viewer reads them. |
| K3 | What happens to a contact that's no longer used? | Decided 2026-11-03 | As accounts (G5): one with lines can only be archived (hidden from pickers and the list unless Show archived, kept in reports); one without can be deleted. |
| K4 | Which journal lines name a contact, and where does a due date come from? | Decided 2026-11-03 | A line on a Receivables or Payables account must name one (the journal form's line gains a contact picker and a due date; the API refuses it otherwise). The due date starts as the entry's date plus the contact's terms and can be changed on the line. Amends T1–T3. |
| K5 | What does the stub API do? | Decided 2026-11-03 | Sample customers and suppliers, with the sample year's credit sales, stock bought on credit and their payments given contacts and due dates, so ageing has something to show; contacts kept per organization for the session. |
| K6 | Opening balances (T9) put one amount on Accounts receivable and payable, with no contact: who owes it? | Decided 2026-11-03 | Split by contact: on the opening balances page, a Receivables or Payables account's balance is rows of contact, amount and due date, which add up to it; the opening entry gets a line per contact, so ageing covers everyone from the start. Amends T9. |

It may surface a framework problem once built; none is known yet. It will test a second picker (C16) inside the journal form's rows.

### Reports (P)
**Status:** Done on a stub API (2026-11-07): P1–P16 decided and built, in seven steps — Contacts (K); the report frame with profit and loss and the balance sheet; the trial balance and the general ledger; cash flow and the VAT summary; aged receivables and payables; Print and CSV; and Excel and PDF files.

**Wireframe:** [`wireframe/ledger-reports-wireframe.html`](../wireframe/ledger-reports-wireframe.html) — the reports as sub-items of Reports in the sidebar; each report with its period, Compare with, Summary and Show zero balances; profit and loss, balance sheet, trial balance, general ledger, cash flow, VAT summary, and aged receivables and payables; Export (print, CSV, Excel, PDF) and the printed page; loading, error and nothing-in-the-period states; an account's cash-flow class in its form.

**What it needs to do:**
- **Say how the organization is doing** — what it earned and spent, what it owns and owes
- **Show the books are sound** — debits equal credits, and every figure traces back to its entries
- **Follow the money and the tax** — where cash came from and went, and what VAT is due
- **Chase what's owed** — who owes the organization, whom it owes, and how late
- **Leave Ledger** — printed, or as a file for an accountant or the tax office

**Problems:**

| ID | Problem | Status | Decision |
|---|---|---|---|
| P1 | Which reports are in the first version? | Decided 2026-11-03 | Eight: profit and loss, balance sheet, trial balance, general ledger (every account's entries for a period, with opening and closing balances), cash flow, VAT summary, and aged receivables and payables (which need Contacts, K). |
| P2 | How is Reports laid out? | Decided 2026-11-03 | As Settings is (S1): each report a sub-item of Reports in the sidebar with a page of its own (`/reports/profit-and-loss`, `/balance-sheet`, `/trial-balance`, `/general-ledger`, `/cash-flow`, `/vat`, `/aged-receivables`, `/aged-payables`); `/reports` opens profit and loss. On a phone they're in the drawer. |
| P3 | How does someone choose what a report covers? | Decided 2026-11-03 | Presets — this and last month, quarter and year, and year to date, following the fiscal year (D2) — or a custom from–to. The balance sheet, trial balance and ageing take an "as at" date instead. All of it is the URL's query, as Transactions' filters are (T6), so a report can be bookmarked; each change replaces the URL, so Back leaves the report. |
| P4 | Can a report put another period beside the one chosen? | Decided 2026-11-03 | Compare with: none (the default), the period before, or the same period last year — one more column, and the change. The balance sheet and trial balance compare with the date that far back. Not the general ledger or ageing. |
| P5 | How much detail does a report show? | Decided 2026-11-03 | By type, then sub-type, then account, with subtotals; accounts with nothing in the period are left out. A Summary switch shows sub-type totals only, and Show zero balances brings the empty accounts back (both in the URL). |
| P6 | What does clicking an account's amount do? | Decided 2026-11-03 | It opens the account's page with its entries for the report's dates (T8, its from–to in the URL), so Back returns to the report as it was. |
| P7 | How does a report leave Ledger? | Decided 2026-11-03 | An Export menu: Print (a print stylesheet: just the report, headed by the organization, the report and the period; the browser's own Save as PDF works too), CSV, Excel (.xlsx) and PDF files. |
| P8 | How are Excel and PDF files made with no third-party packages? | Decided 2026-11-03 | By small writers of Ledger's own (file output is out of Mana's scope): an .xlsx as an uncompressed zip of its XML parts, with CRC-32; a PDF in the built-in Helvetica, its tables laid out by Ledger. |
| P9 | How do this year's and earlier years' profit show on the balance sheet, with no closing entries? | Decided 2026-11-03 | Worked out, as Xero and QuickBooks do: Current year earnings (income less expenses since the fiscal year started) and earlier years' folded into Retained earnings; no entries are made. |
| P10 | How do reports treat accounts in another currency (G7)? | Decided 2026-11-03 | At the rate on the report's date (the latest used by then), with the difference from what was recorded as an Unrealised exchange gain or loss in profit and loss (other income or expenses), so the balance sheet balances. |
| P11 | How does the cash flow statement work? | Decided 2026-11-03 | The direct method: each cash or bank line in the period, classed by the account on the other side of its entry — fixed assets investing, loans and equity financing, the rest operating — with cash at the start and the end; moves between cash accounts leave it out. An account can override its class in its form (amends G4). |
| P12 | Where do the VAT summary's figures come from? | Decided 2026-11-03 | The accounts under the Tax sub-type: what each collected (credits) and paid (debits) in the period, and the net to pay or reclaim. |
| P13 | How does ageing work? | Decided 2026-11-03 | As at a date, by contact: a contact's payments settle their oldest amounts first, and what's left goes in brackets by due date — not yet due, 1–30, 31–60, 61–90 and over 90 days overdue — with totals. A contact's row opens their page. |
| P14 | Who can open Reports? | Decided 2026-11-03 | Every role: a viewer reads everything (S5), and reports change nothing. |
| P15 | What shows while a report loads, fails, or has nothing in its period? | Decided 2026-11-03 | As the dashboard does (D10): a placeholder the first time, the last figures dimmed while new ones load, a message with Try again, and "Nothing was recorded in this period" (with the period) when it's empty. |
| P16 | What does the stub API do? | Decided 2026-11-03 | Works each report out from the stub's entries (and contacts, K5): one endpoint per report, taking the period, Compare with and the switches. |

It surfaced no framework problem. It tested many sub-items in the sidebar (C11), state kept in the URL's query (T6), large tables, and a download from the browser, and they held.

### Invoices and bills (I)
**Status:** Being built (2026-11-09): I1–I14 decided and wireframed; steps 1 (Settings' groundwork, contacts' address and TIN), 2 (invoices, drafts and issuing), 3 (payments), 4 (changing an issued invoice) and 5 (credit notes) are done, of seven — Settings' groundwork (tax rates, what invoices show, numbering) and contacts' address and TIN; invoices, drafts and issuing; payments; changing an issued invoice; credit notes; bills (Purchases); the PDF, Print and Mark as sent.

**Wireframe:** [`wireframe/ledger-invoices-wireframe.html`](../wireframe/ledger-invoices-wireframe.html) — Sales and Purchases as sidebar items with sub-items; the invoices list by status; an invoice's page in each status, with Record payment and Void; the invoice and bill form, prices before or including tax; crediting an invoice; the invoice as a PDF; the bills list; an invoice's read-only entry in Transactions; Settings' Tax rates, what invoices show (Organization) and their numbers (Books); loading, error and none-yet states.

**What it needs to do:**
- **Charge customers properly** — a numbered invoice with lines, tax and a due date, that puts what they owe in the books
- **Record what suppliers charge** — their bills, under their own numbers
- **Know what's paid** — payments and credit notes settle the documents they're for, and ageing agrees
- **Hand over a proper document** — a PDF with the organization's and customer's details and tax numbers

**Problems:**

| ID | Problem | Status | Decision |
|---|---|---|---|
| I1 | Which documents are in the first version? | Decided 2026-11-08, amended 2026-11-09 | Sales invoices, purchase bills and credit notes. A credit note is made from an invoice (or bill), crediting some or all of its lines, and reduces what's owed on it; a credit beyond that stays with the contact and settles their next documents first. Quotes, recurring invoices and cash sales wait. *Amended:* a credit note has no draft — Credit this invoice numbers it and puts it in the books at once — and a mistake in one is put right by voiding it (while it's out of the locked period: its entry comes out, it stays marked void, its number isn't used again) and crediting the invoice afresh. |
| I2 | What goes on a line? | Decided 2026-11-08 | Free lines: description, account (income on an invoice; expense or asset on a bill, with the account picker, C16), quantity, price and tax rate. A catalogue of items waits. |
| I3 | How does tax work? | Decided 2026-11-08 | Tax rates in a new Settings section, each a name, a percentage and the Tax account its tax goes to (so the VAT summary, P12, shows it), one the default; a rate in use is archived, not deleted, and its percentage is fixed. Each document says whether its prices are before tax or include it. Ghana's VAT is one rate since January 2026 (20%: VAT 15%, NHIL 2.5%, GETFund 2.5%, not stacked). |
| I4 | Which currency can a document be in? | Decided 2026-11-08 | The base currency only, so payments make no exchange gains or losses. Other currencies wait. |
| I5 | How does a document reach the books? | Decided 2026-11-08 | Issuing an invoice (entering a bill) makes its journal entry — Receivables against income and tax, naming the customer with the due date (K4); for a bill, the lines and input tax against Payables. The entry shows in Transactions, its reference the document's number, read-only for everyone, linked to the document. |
| I6 | What can change once it's issued? | Decided 2026-11-08, amended 2026-11-09 | A draft changes freely and isn't in the books. An issued document can be edited, its entry rewritten, until a payment or credit note is recorded on it; then only a credit note changes it. An unpaid one can be voided, taking its entry out; it stays, marked void, its number not used again. Nothing dated on or before the lock date changes (S7). *Amended:* "paid" means anything at all paid on it — a payment recorded on it, or one entered in Transactions that settles it oldest first — since an edit could otherwise drop the total below what's been paid; and an issued invoice dated on or before the lock date can be neither edited nor voided, though a payment can still be recorded on it. |
| I7 | How do payments settle documents? | Decided 2026-11-08, amended 2026-11-09 | Record payment on a document (date, amount, the cash or bank account, a reference) makes an entry settling that document; part payments leave it part paid. Any other payment to or from the contact, entered in Transactions, settles their oldest open documents and charges first, as ageing does (P13), so statuses and ageing always agree. Overdue isn't stored: an issued document with something owed past its due date. *Amended:* a payment is no more than what's owed on its document — a larger one is entered in Transactions; its entry is read-only in Transactions, and a mistake is put right on the document, by removing the payment (which takes its entry out) and recording it again. |
| I8 | How are documents numbered? | Decided 2026-11-08 | Invoices `INV-0001` and credit notes `CN-0001`, each with a prefix and next number in Books, as journal entries (S6). A draft has none: it gets the next when issued, so numbers have no gaps. Bills and suppliers' credit notes keep the supplier's own number, required and unique for that supplier. |
| I9 | What does the document show, and how? | Decided 2026-11-08 | A PDF from Ledger's own writer (P8) in the built-in Helvetica, so amounts are in the currency's code (GHS 1,250.00), not ₵. Settings › Organization gains what invoices show: address, phone, email, TIN and VAT registration number (S2 left them for this). Contacts gain an address and a TIN, for "Bill to" (amends K1). Print uses the same layout. Reporting invoices to GRA electronically (E-VAT) waits for a real server. |
| I10 | How does an invoice reach the customer? | Decided 2026-11-08 | Download its PDF or print it; Mark as sent records when it went out. Emailing waits for a real server. |
| I11 | Where do the pages go? | Decided 2026-11-08 | Two sidebar items between Transactions and Contacts: Sales (Invoices, Credit notes) and Purchases (Bills, Credit notes), unfolded while one of their pages shows, as Reports (P2). Each list has a tab per status with counts, a search and dates, in the URL (T6), 25 to a page; each document has its page and form. |
| I12 | Who works with them? | Decided 2026-11-08 | Anyone who records (S11) creates, issues, records payments, credits and voids; a viewer reads and downloads. The owner and admins manage tax rates and what invoices show, as the rest of Settings. |
| I13 | What about the sample year? | Decided 2026-11-08, amended 2026-11-09 | Its credit sales become issued invoices and its stock bought on credit bills, with their payments recorded on them, plus a draft, an overdue invoice and a voided one. *Amended:* the credit sales had VAT at 16%; as invoices they're charged Ghana's 20% (I3), so what the wholesalers owe, VAT payable and ageing are higher than before (receivables GH₵ 6,649.80 on SAMPLE_TODAY, was 6,428.14); cash is as it was. |
| I14 | What does the stub API do? | Decided 2026-11-08 | Keeps documents, tax rates and the new settings per organization for the session; issuing, paying, crediting, editing and voiding make, rewrite and take out their entries as above; the lists filter, search and page. |

It may surface framework problems as it's built; none is known yet. It will test a form whose lines add up as they're typed, a third picker (contacts on a document), and the menu button pattern again (More).

### Not yet planned
Nothing else, for now.
