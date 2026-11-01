# Mana & Ledger — Development Roadmap

_Last updated: 2026-10-24_

## Approach

Ledger — a sellable, multi-tenant accounting app — is the baseline project driving Mana's required feature set. Every problem below is open. Nothing here is a conclusion, including anything that was previously discussed — the point of this document is to question each one from scratch and arrive at a solution deliberately, before any of it gets built.

**Build sequencing:**
1. Core framework usable with no build step (CDN-like, similar to Vue's global build)
2. SFC compilation layer on top of that working core
3. Additional dev-experience features (JSX support, etc.)

**Document structure:** one section per app module. Each lists what the module needs to do, and the open problems it surfaces. Problems that cut across modules are tracked once, centrally, so a problem surfaced by one module stays visible to every later module that runs into it too.

---

## Framework Status

### Current codebase
Mana was reset on 2026-10-05 to be rebuilt modularly. What exists today:
- **`Application`** — `mount()` follows R1: resolves the target, warns on a missing target or a second mount, falls back to the target's HTML as the template, clears the target, mounts the root, and marks it (`data-m-app`, removes `m-cloak`). `unmount()` tears the root down and restores the target's original child elements.
- **`createApp()`** — factory over `new Application()`
- **`Component`** — `{ components?, props?, setup?, template? }`. `setup(props)` runs once per instance and returns the template's bindings (`ComponentBindings`); props are C2. `defineComponent()` types `setup()`'s props from the declaration.
- **Template parsing** (`src/parser/`) — `TemplateParser.exec(source, start?)` is the entry point. It returns a `TemplateExtract` (the nodes plus the source span they came from), and caches successful parses by source and start; a failed template isn't cached, so it can be fixed and parsed again.
  - `TemplateLexer` runs an ordered list of reader functions over a cursor with two modes (`default`, `parameter`). Text is the fallback. It reads comments, interpolations, start tags (with a void flag for exact lowercase void names), directives, attributes, `>` / `/>`, and end tags.
  - `TemplateStage` holds a stack of open elements (option B). There's one refiner per token type, and it reports mismatched, stray, unclosed and unfinished tags. Every open element's source range grows as tokens arrive, so a parent's range covers its children.
- **Shared bases** (`Cursor<TMode>`, `Lexer`, `Parser`, `Stage`) — the template and script classes extend these.
  - `Lexer` owns the reader loop. Subclasses fill in what happens to an unclaimed character, before a token is added, at the end, and when to stop early.
  - `Parser` owns the token-to-refiner loop and ends the stage.
  - `Stage` owns the ended state: `end()` runs the subclass's `conclude()` once, and each change to a stage calls `guard()` first.
  - Every stage must produce a `ParseExtract`, currently `TemplateExtract | ScriptExtract`.
  - Each lexer and parser is used through its static `exec()`.
- **Directives** — a single generic reader splits `m-name:argument.modifier="value"` and the `:` alias for `m-bind`. Built-ins are defined once in `DEFINITIONS` (`src/internal/directive.ts`). Their token types are derived from that table, and a draft is checked against its definition by the `conformsToDirective` type guard. `m-bind`, `m-if`, `m-else-if`, `m-else`, `m-on` and `m-model` are built in so far, with `@` as the alias for `m-on`. A definition can also list `accepts`, the script node types its value may be (this narrows the token's value type too), and `hosts`, the tag kinds and tags it may sit on, with an argument rule per host. `TemplateStage.cap()` checks hosts once the whole tag is known. A definition can also set `syntax: "body"`. The value is then an expression if the code is a single one; otherwise it's function-body code (`;`-separated statements, with empty ones allowed). `m-on` does this, and its value type becomes `ScriptExtract<ScriptBody | ScriptNode>`. Values must be quoted, for directives and plain attributes alike: inline templates always come back quoted once the browser has read them, so string templates follow the same rule. `role=alert` or `@submit=submit` gives `Values must be quoted (at …)`. Any other `m-…` name parses as a custom directive (`isCustom: true`), whose value is an expression.
- **Script parsing** — `ScriptParser.exec(source, start, terminator?)` takes over at a directive value or `{{` and reads up to the closing quote or `}}`. It returns a `ScriptExtract`, and the template lexer resumes right after it. So far it reads identifiers, strings (escapes decoded), numbers (decimal, hex, binary, octal, BigInt), the value keywords `true`, `false` and `null`, array literals, computed (`a[b]`) and optional (`a?.b`, `a?.[b]`, `f?.()`) access, object literals (nesting, shorthand properties, trailing commas) dot member access (`a.b.c`, left-nested), the comparison operators (`==`, `!=`, `===`, `!==`, `<`, `>`, `<=`, `>=`), arithmetic (`+`, `-`, `*`, `/`, `%`, `**`), the logical operators (`&&`, `||`, `??`), the prefixes `!`, `+`, `-` and `typeof`, assignment (`=`, right-associative, onto an identifier or member only), the conditional operator (`a ? b : c`, right-associative) function expressions (`function name(a, b) { statements }`; plain parameters only, statements separated by `;`) calls (`f(a, b)`, binding as tightly as `.`), grouping (`(a + b)`, kept as a `group` node) and arrow functions (`(a, b) => …` or `e => …`, with an expression or a block body). Reserved words are rejected as values but allowed as names: object keys and properties after a `.`. `ScriptStage` keeps a stack of frames, each with its own mode: the root value, one frame per open `{` (closed by its `}`, mirroring `TemplateStage`'s open elements), and one per `?`. Where a value starts, `(` is a group or an arrow function's parameters. The two read the same until after the `)`, so the lexer looks ahead to the matching `)` for a `=>` and marks the token. An arrow function reuses the function frame, and an expression body closes the way a conditional's alternate does, in `settle()`. A call's `(` (after a finished value) takes the bare value before it as the callee and opens a call frame for the arguments; the finished call is placed back when its `)` arrives. A `function` opens a function frame: it reads its header (name, parameters) in modes of its own, then holds statements, as body code's root does, until its `}`. A conditional frame has no closing token, so it's closed implicitly: once its alternate is finished, the next `,`, `}`, `:` or the end of the value closes it. Binary operators use shunting-yard: each frame keeps a `pending` stack of left operands and operators, and folds whatever binds at least as tightly before pushing a new operator. Precedence comes from one table in `internal/script.ts`, grouped by kind (binary, logical, prefix, assignment), which uses JavaScript's own numbers and is matched longest-symbol-first. The lexer only reads the symbol; the stage decides its kind from position: in operand position, it's a prefix. Prefixes wait on the same stack, so `!a.b` is `!(a.b)`. `?` folds everything except a waiting assignment, so `a = b ? c : d` assigns the whole conditional. Whatever takes a frame's value (`?`, a conditional's `:`, an object property, the end) folds the stack first. Body code and function bodies hold statements (`return`, `let`/`const`, `if`/`else`, blocks; see R10 in the log).
- **Parse tree** — anything written as a tag is a `TemplateTag`. It's one of three node types, chosen by the start tag's `kind`: `element` (native), `component`, or `artefact` (a built-in component such as `<template>` or `<slot>`).
  - The three are derived from `TemplateTagKind` by one mapped type: `TemplateTag<"component">` is the component node, and bare `TemplateTag` is the union of all three.
  - `TemplateTagHead` (the start tag and parameters) is what the stage holds until the tag's `>`.
  - The lexer doesn't produce `artefact` yet.
  - An `m-if` chain is grouped, once the template is parsed, into a `conditional` node whose `branches` each hold a tag and the directive that decides it (R6).
- **Renderer** (`src/renderer/`) — `Renderer.exec(templateOrNodes, scope)` builds entities against a `RenderScope`: the owning component's local registry plus the app-wide one, and later the `setup()` bindings. The entities are `TextEntity`, `CommentEntity`, `InterpolationEntity`, `ElementEntity` (sets static attributes, keeps `:attr` bindings live (R4) and listens for `@event` (R5) and keeps a form control in step with `m-model` (R8)), `ConditionalEntity` (an `m-if` chain, R6), `ListEntity` (an `m-for` list, R7), `ComponentEntity`, and the artefacts `SlotEntity` (C9), `TemplateEntity` and `DynamicEntity` (`<component :is>`).
  - **Hierarchy (2026-10-27):** `TagEntity` is the base of everything written as a tag (`ElementEntity`, `ComponentEntity`, `ArtefactEntity`); it holds `children`, and its `unmount()` takes them out, then calls `release()` for what the tag holds itself. `ArtefactEntity` is the base of the built-in components; having no element of its own, it mounts its children where it stands.
  - A component node is looked up (local first, then app-wide). If it isn't registered, it falls back to an element.
  - Each `ComponentEntity` renders its definition's template in a new scope, builds its props from the tag's parameters (C2), passes the rest on to its root (C10), and gives its children to its slots (C9).
- **Where code lives.** Everything is defined either in a main folder (`parser/`, `renderer/`, `reactivity/`, and the core at the top of `src/`) or in `src/internal/`.
  - `src/utilities/` only exposes things to code outside the package, with one file per main folder: `core.ts`, `parser.ts`, `renderer.ts` and `reactivity.ts`. Each re-exports selected names from `internal/`, and nothing inside the package imports from `#utilities`.
  - `#internal/*` is an import path only, not one of the package's public exports.
  - DOM helpers are split by subject (2026-10-24): `internal/element.ts` (tags), `internal/attribute.ts` (applying, merging and normalising attributes) and `internal/event.ts` (m-on's guards).
- **Console tools** (`internal/debug.ts`, 2026-10-24) — once an app mounts, `__MANA__` is on the page: `__MANA__.tree()` logs every app's components as a tree with their props and state; `__MANA__.inspect(target)` logs and returns the component that rendered an element (a node, `$0` in the browser's devtools, or a selector); `__MANA__.apps` lists the mount targets. What they log is bound both ways: each component keeps a pair of views (`state`, `props`), proxies over plain copies an effect keeps current, so they follow the page, and writing a key writes the component (`temp1.email = "x"` after "Store as global variable"); a binding that isn't a ref, or a prop other than an m-model one, warns instead. `__MANA__.stores()` (2026-10-29) logs every app's stores — `state` (private `_` bindings included) and `getters` — and returns their snapshots by name; setting a ref's key in `state` sets the store. Components are named by an optional `name`, then the tag they're used at. `Entity` has `entities` and `owns(node)` for this; `ComponentEntity.inspect()` gives the snapshot. Always on until there's a production build.
- **Options objects** (2026-10-24) — several optional parameters are gathered into an options type: `ScriptParser.exec(source, { start, terminator, syntax })`, `ScriptLexer.exec(source, { start, terminator })`, `new Environment(bindings, { props, locals, parent })`, `new ComponentEntity(definition, scope, { usage, inherited })`.
- **Package layout** — `#`-prefixed internal imports and public subpath exports, compiled from `src/` to `build/` by `tsc` under `strict` and `noUncheckedIndexedAccess`.

- **Reactivity** (`src/reactivity/`). See R3 in the log.
  - `Signal` is the one primitive. On top of it sit `Ref` (makes plain-object values reactive), `Computed` (lazy), `Effect` and `Scope` (ownership). The shared tracking state is in `internal/tracking.ts`, the `reactive` implementation (plain objects only, until R7) in `internal/reactive.ts`, and the helpers in `internal/reactivity.ts`. All of them are exposed through `utilities/reactivity.ts`.
  - Wired into components: each `ComponentEntity` runs `setup()` untracked, inside a `Scope` of its own (a child component's scope belongs to its parent's), and puts the bindings in its template's `RenderScope`. `unmount()` disposes the scope. The bindings reach the template through an `Environment` (`RenderScope.environment`).

**Milestone:** `mana-project/src/App.ts` parses completely (2026-10-23): every directive value and interpolation becomes a script tree.

**Milestone (2026-10-23):** `App.ts`, `TextField`, `Button` and `AppLogo` all parse, and the app mounts with all three components rendered.

**Progress (2026-10-23):** `App.ts`'s arrow function and function expression examples parse. Its two unquoted values (`role=alert`, `@submit.prevent=submit`) are now errors by design; with them quoted, `App.ts` parses completely and the app mounts with every component.

**Progress (2026-10-24):** `{{ }}`, `:attr` and `m-if` chains are live. In the sign-in page, the form's `is-submitting` class and `aria-busy` follow `submitting`, and the server alert appears only when `serverError` is set.

**Progress (2026-10-24):** `@event` is live: the sign-in form's `@submit.prevent="submit"` validates, sets `submitting` and shows the server alert on failure.

**Progress (2026-10-24):** props (C2). `Button` and `TextField` declare theirs with `defineComponent()`, so the sign-in page's labels, field errors, password toggle and button state all work.

**Milestone (2026-10-24):** the sign-in page works end to end: typing fills `email` and `password` through TextField (`m-model`, R8 and C4), validation shows field errors, the password toggle keeps what was typed, and submitting signs in or shows the server alert.

**Milestone (2026-10-24): the open framework problems before the dashboard and routing are solved.** Four groups: expressions (R10), component plumbing (C10, C3, C9), lists (R7), and the loose ends (spread `m-bind`, `$attrs`, `m-on` with an object, dynamic arguments, key and mouse modifiers, checkbox and option values, a writable model prop).

**Progress (2026-10-27):** routing (C5) has started. Decided: the router lives in mana's core (`src/router/`, exported next to `createApp`; it can move to its own package later), uses the History API, reaches components through provide/inject, and renders through `<Component :is>`. Step 1 is done: `provide()`/`inject()`/`injectionKey()`, `app.provide()`, `app.use(plugin)`, and `<Component :is>`.

**Milestone (2026-10-28): routing works (C5).** Step 2: `createRouter`, `<RouterView>`, `<RouterLink>`, `useRouter()`/`useRoute()`. Step 3: `router.beforeEach` guards (run in the app's context, the first navigation included) and route `meta`. In Ledger, the signed-in user is app-level state (`session.ts`, A8), the guard keeps pages to signed-in or signed-out users, and sign in → landing page → sign out works end to end. Artefacts are written in PascalCase and resolve first (C1).

**Progress (2026-10-28):** app-wide state (C6). Decided: stores akin to Pinia — setup-style only, installed as a plugin (`app.use(createStores())`), writable from outside, with encapsulation left to each store (`computed()`, `readonly()`). Step 1 is done: `defineStore`, `createStores`, `$id`, `$reset()`, `readonly()`; Ledger's session is a store. Step 2: `$subscribe`/`$onAction`. Step 3: persistence, and private `_` bindings. Step 4: `__MANA__.stores()`. Step 5: an app-level event bus (Vue 2's `$on`/`$emit`).

**Milestone (2026-10-29): app-wide state (C6) is done** — stores, subscriptions, persistence with private `_` bindings, console tools, and the app event bus.

**Milestone (2026-10-29): the auth pages are done** — sign in, create account, forgot and reset password, legal placeholders, and the landing page, end to end against a stubbed API.

**Progress (2026-10-29):** A2 built — the confirmation banner in a shared signed-in layout, and the confirm-email page.

**Milestone (2026-10-29): every Auth question is decided and built** (A1–A8), with `<Teleport>` (C7) for the toasts.

**Progress (2026-10-31):** the dashboard is wireframed with its open questions (D1–D10) and the framework problems it surfaces (R12–R14, C11).

**Milestone (2026-11-01): the framework pieces the dashboard needs are built** — `onMounted`/`onUnmounted` (R14), `resource()` (R12), SVG (R13), and nested routes (C11), with routes now written Laravel's way: `{param}` paths, `where` constraints, named routes and named middleware.

**Progress (2026-11-01):** the dashboard, steps 1–3 — the sidebar layout with placeholder sections (D1), the figures for a period with their loading and error states (D2–D4, D10), the income and expenses chart in SVG and the Owed card (D6, D7). It surfaced C12.

**Milestone (2026-11-01): the dashboard is done** (D1–D10) on a stub API — the sidebar layout, the period's figures, the income and expenses chart, what's owed, recent transactions, the first-run checklist for a new organization, and Create account's Currency field.

**Next:** plan the next module — Accounts (the chart of accounts) or Transactions (journal entries), which the dashboard's links, checklist and figures already point to. Open from the dashboard: C12 (typed object and array props). Not yet in the script parser: loops, `try`/`catch`, `throw`, destructuring, spread, template literals, `new`, `++`/`--`.

### Earlier iteration (before the reset)
Reference only — none of it carries over, and each piece is an open problem again below. The reactivity core (Signal/Ref/Computed/Effect, `watch`/`watchEffect`, collection instrumentation) is in this repo's history before commit `9eeb96b`. The `htmlparser2`-based template parser and the Vite SFC plugin lived in separate packages. Directives covered `m-if`/`m-else`, keyed `m-for` and native `m-model`.

### Built-in directives (planned)
The directives the Auth screens need. Their exact behaviour is open; each row names the problem that settles it.

| Directive | Shorthand | Auth uses it for | Settled by |
|---|---|---|---|
| `m-if` / `m-else-if` / `m-else` | — | field errors, the server alert, the verification banner, the organization field | R6 |
| `m-for` | — | the error list in a toast | R7 |
| `m-bind` | `:` | `disabled` while submitting, `type` for show/hide password, `aria-invalid`, `aria-pressed` | R4 |
| `m-on` | `@` | form submit, the show/hide toggle, sign out, closing a toast | R5, C8 (modifiers) |
| `m-model` | — | every input | R8 (native), C4 (components) |
| `m-cloak` | — | hiding an inline root template until it's mounted | R1 |

### Open problems
No proposed answers — just the questions themselves, and which module first ran into each one. IDs stay fixed so a problem can be referred to in discussion and commits.

#### Core runtime
| ID | Problem | Surfaced by |
|---|---|---|
| R1 | What is a component definition, and what happens to it between `createApp()` and something on screen — what does `mount()` actually do? **Decided** — see log. | Auth |
| R2 | How is a template written and turned into DOM with no build step? **Decided** — see log. | Auth |
| R3 | How does a change in state reach the DOM — what re-runs, and how much of the page is touched? **Partly decided** (the reactivity core) — see log. | Auth |
| R4 | How are text and attributes bound to state (a button label that changes while submitting, `aria-invalid`, `disabled`)? **Decided** for elements — see log; on component tags, `:prop` passes props (C2), and the rest waits for C10. | Auth |
| R5 | How are DOM events wired to component code (form submit, show/hide password)? **Decided** for elements — see log; events on component tags wait for C3. | Auth |
| R6 | How does a template show or hide a branch (field errors, the server alert, the verification banner)? What may sit between an `m-if` and its `m-else` — whitespace, comments? **Decided** — see log. | Auth |
| R7 | How does a template repeat content for a list (the error list in a toast)? **Decided** — see log. | Auth |
| R8 | How do native inputs stay in sync with state? **Decided** — see log. | Auth |
| R9 | When a component or branch goes away, what cleans up its effects and listeners? **Decided** — scopes own and dispose effects; `m-if` branches and `m-for` rows have scopes of their own; listeners go with an `AbortController` per element, observers are disconnected — see R3, R6 and R7 in the log. | Auth |
| R10 | How are template expressions (interpolations, directive values) understood and evaluated — handed to `new Function` as raw source, or parsed into a tree first? Which syntax is supported in the no-build-step stage: JavaScript only, or TypeScript too? `m-for`'s `item in list` isn't a JavaScript expression at all. **Decided** (parsed into a tree first, evaluated by walking the tree; a JavaScript subset) — see log. | Auth |
| R11 | Should attribute values and text in templates decode HTML entities (`&quot;`, `&amp;`, `&lt;`)? Today they stay literal, so `:style="'url(&quot;…&quot;)'"` keeps the `&quot;`. | Framework (found 2026-10-26) |
| R12 | How does a page load the data it shows — where does the request start, what shows while it's in flight or after it fails, and what happens to an answer that arrives after the page has gone? (Async data orchestration is left to userland; the framework's part is what the page needs from it.) **Decided** (2026-10-31) — a `resource(() => fetch…)` helper: reactive `data`, `loading`, `error` and `reload()`; it fetches again when what it reads changes, and ignores answers that arrive late or after its component has gone. | Dashboard |
| R13 | How does a template render SVG (charts, icons)? Its elements have to be created in the SVG namespace, and `isHTMLTag` doesn't know SVG tags. **Decided** (2026-10-31) — `<svg>` and the SVG elements inside it are created in the SVG namespace; `<foreignObject>` switches back to HTML; attributes keep their case. *Revised 2026-11-01:* only names on the SVG 2 element list count as SVG inside an `<svg>`. | Dashboard |
| R14 | Does a component need lifecycle hooks (after it's mounted, before it goes) — for timers, measuring the DOM, or cleaning up something that isn't an effect? **Decided** (2026-10-31) — `onMounted()` and `onUnmounted()`, called in setup(). | Dashboard |

#### Components and app structure
| ID | Problem | Surfaced by |
|---|---|---|
| C1 | How does the runtime tell a component tag apart from a native element? **Decided** — see log. | Auth |
| C2 | How does a component declare and receive data from its parent? **Decided** — see log. | Auth |
| C3 | How does a component communicate upward to its parent? **Decided** (`emits` and `emit()`) — see log. | Auth |
| C4 | Should two-way binding work on custom components — and if so, by what mechanism? **Decided** (a linked prop) — see log. | Auth |
| C5 | How do views get navigated between? How are routes restricted by auth state — signed-in only, and signed-out only (`/login` opened by someone already signed in)? **Decided** — a router in mana's core with History API URLs, `<RouterView>`/`<RouterLink>`, and `router.beforeEach` guards reading route `meta`; see C5/C6 in the log. | Auth |
| C6 | How is state that many components need (e.g. the current user) made available without threading it through every layer as props? **Decided** — `provide()`/`inject()` with typed keys (`injectionKey<T>()`), in setup, on the app, and in navigation guards; app-wide state lives in stores (`defineStore`, `createStores()`, 2026-10-28); see C5/C6 and C6 — Stores in the log. | Auth |
| C7 | How does content render outside its component's position in the DOM (modals, toasts)? **Decided** (2026-10-29) — `<Teleport to="…">`, an artefact; see C7 in the log. | Auth |
| C8 | Do event modifiers (`.prevent`, `.stop`, etc.) belong in the framework, or in component code? **Decided** — in the framework, described by `m-on`'s definition: Vue's event, key, system-key and mouse-button modifiers, and any key in kebab-case — see R5 and the loose ends in the log. | Auth |
| C9 | How does a parent pass markup into a component (a field whose label row carries a "Forgot password?" link)? **Decided** (slots) — see log. | Auth |
| C10 | What happens to attributes passed to a component that it doesn't declare (`id`, `autocomplete`, `aria-*`) — do they land on its root element, an inner element, or nowhere? **Decided** (Vue's fallthrough) — see log. | Auth |
| C11 | How do pages share a layout (today each signed-in page wraps itself in `<AppLayout>`)? Does the router need nested or layout routes, and how does navigation mark the current section (`/accounts/42` under Accounts)? **Decided** (2026-10-31) — nested routes (`children`; a layout renders a nested `<RouterView>`, and meta, middleware and `where` constraints apply to the whole branch), and `router-link-active` by path prefix (`/accounts` is active on `/accounts/42`; `/` only exactly). | Dashboard |
| C12 | How does a prop declare a specific object or array type (a chart's series, a table's rows), so `setup()` gets it typed, without a cast? Today a prop's `type` is a constructor, so `Array` gives `unknown[]`; Vue's answer, `type: Array as PropType<Series[]>`, is a cast. (Surfaced by the dashboard's chart, which is drawn in the page's own template for now.) | Dashboard |

### Explicitly out of framework scope
Left to userland or the ecosystem, matching how Vue itself handles these — worth re-questioning too if any of these turns out to need more thought:
- Form validation libraries
- i18n
- PDF/print output
- Async data-loading orchestration

---

## App Modules

### Auth — login & register
**Status (2026-10-29):** all the auth pages are built in `mana-project`, following the wireframe: Sign in, Create account (name, email, organization, password with confirmation, required terms checkbox; registering creates the organization and signs in), Forgot password, Set a new password (`/reset-password?token=…`), placeholder Terms and Privacy pages, and the post-sign-in landing (name and organization in the top bar, Sign out). Pages live in `src/views/`, routes and the guard in `src/router/`, the session in `src/stores/session.ts` (persisted per tab), app events in `src/events.ts`, and a stubbed API in `src/api.ts` (`ApiError` carries the field an answer is about). Signed-in pages share `components/AppLayout.ts` (top bar, then the email confirmation banner, then the page); the banner (`VerifyBanner`) offers Resend link and × (hidden until the next sign-in), and `/verify-email?token=…` confirms (A2). Field errors show under their fields; other rejections are toasts (`stores/toasts.ts`, `components/ToastHost.ts`, rendered into `<body>` through `<Teleport>`), cleared on navigation (A4).

**Wireframe:** [`wireframe/ledger-auth-wireframe.html`](../wireframe/ledger-auth-wireframe.html) — sign in, create account and the post-sign-in landing, with controls for each state (empty, filled, field errors, server error, submitting) and the open questions annotated on screen.

**What it needs to do:**
- **Login** — collect credentials, succeed into the app, fail with something the user can act on
- **Register** — collect enough to create an account, succeed into the app
- **Sign out** — leave the app from the landing screen

**Open problems:**

| ID | Problem |
|---|---|
| A1 | Does registering create a new organization, join an existing one, or something else — and does that even belong in this module's first version? **Decided** (2026-10-29) — a new organization, owned by the person registering; joining by invite comes later. |
| A2 | Does an unverified email restrict anything, or is verification orthogonal to access? If a banner shows, where does it live and how is it dismissed? **Decided** (2026-10-29) — it restricts nothing. A banner under the top bar on every signed-in page asks to confirm, with Resend link; × hides it until the next sign-in, and confirming removes it. The emailed link leads to /verify-email?token=… (open to anyone). |
| A3 | Where do form fields live — one-off markup, or a reusable component that owns its label, value and error? (If reusable: see C2–C4.) |
| A4 | Where do errors go — inline, a toast, or both — and where does a server rejection (wrong credentials, email already taken) belong? Does the answer depend on whether C7 exists yet? **Decided** (2026-10-29) — field errors under their fields (a server rejection about one field goes on it); anything else is a toast, with a way on when there is one. |
| A5 | Is "Forgot password?" part of the first version? If so, it brings at least one more screen. **Decided** (2026-10-29) — yes: /forgot-password (asks for an email, never says whether it has an account) and /reset-password?token=… (new password and confirmation). |
| A6 | Is a password confirmation field needed, or is show/hide enough? Who enforces password rules: the page, the server, or both? **Decided** (2026-10-29) — a confirmation field; the page checks (filled, at least 8 characters, matching) and the server has the final say. |
| A7 | Does a product that will be sold need terms and privacy consent before an account exists? **Decided** (2026-10-29) — a required "I agree to the Terms of Service and the Privacy Policy" checkbox (placeholder pages at /terms and /privacy). |
| A8 | After sign-in, who holds the current user, what reads it (navigation, guards, API calls), and what is allowed to change it? (See C6.) **Decided** — app-level state: a session provided on the app; pages and the guard read its read-only `user`; only `signIn()`/`signOut()` change it. |

A working login/register flow also can't avoid R1–R10, C1–C6 and C9–C10.

### Dashboard
**Status:** Done on a stub API (2026-11-01): D1–D10 decided and built, with R12–R14 and C11 in the framework. Real figures wait for the Accounts and Transactions modules; the sidebar's other sections, New journal entry and each entry's page are placeholders until then.

**Wireframe:** [`wireframe/ledger-dashboard-wireframe.html`](../wireframe/ledger-dashboard-wireframe.html) — the signed-in shell with navigation (sidebar or tabs), and the dashboard with data, for a new organization, loading, and failed to load; no open questions left on it.

**What it needs to do:**
- **Show where the business stands** at a glance, for a period the user picks
- **Lead to the other modules** (Accounts, Transactions, Reports, Settings), and to the most common action
- **Show what happened lately**
- **Guide a new organization** that has nothing to show yet

**Open problems:**

| ID | Problem |
|---|---|
| D1 | How does the signed-in app navigate between modules — a sidebar or tabs across the top, and how does it fold on a phone? Which modules are in the first version? **Decided** (2026-10-31) — a left sidebar; on a phone, a Menu button in the top bar opens it as a drawer. Modules: Dashboard, Accounts, Transactions, Reports, Settings. |
| D2 | Which periods can be picked, and which is the default? Does the organization's fiscal year decide where "this year" starts? Is a custom range needed? **Decided** — this month (default), this quarter, this year, following the organization's fiscal year (Settings, January by default); custom ranges belong in Reports. |
| D3 | Which shortcuts belong on the dashboard (a new journal entry, a new account, …)? **Decided** — New journal entry only. |
| D4 | Which key figures come first, and how is each worked out from the chart of accounts (which accounts count as cash and bank, income, expenses)? Compared with what — the previous period, the same period last year, or nothing? **Decided** — cash and bank, income, expenses, net profit for the period, worked out from account types, each compared with the previous period of the same length. |
| D5 | One currency per organization? Where is it chosen, and how are amounts written (symbol, negatives, rounding)? **Decided** — several currencies: the organization's base currency is chosen at sign-up (a Currency field on Create account, GH₵ by default) and can't change once there are transactions; an entry in another currency records the rate used (prefilled with the last one). The dashboard shows the base currency. |
| D6 | Is a chart part of the first version? Which one, over how long? **Decided** — income and expenses by month, last six months, as bars (needs R13). |
| D7 | Receivables and payables need invoices and bills: is invoicing part of Ledger, or does it only record journal entries? **Decided** — journal entries first; the Owed card shows the Accounts receivable and Accounts payable balances. Invoices and bills are a later module. |
| D8 | Which recent activity shows — whose, how much, what a row shows (one amount, or debits and credits), and where a click leads? **Decided** — the five latest journal entries, anyone's: date, reference, description, account, amount; a row opens the entry; View all goes to Transactions. |
| D9 | What does a new organization with no accounts or transactions see? Is the chart of accounts started from a template? Which first steps, and do they go away once done? **Decided** — the chart of accounts starts from a small-business template; the dashboard shows a checklist (confirm email, review the chart of accounts, record the first transaction) until it's done. |
| D10 | While figures load, and if loading fails: placeholders, a spinner, a message in place, or a toast (A4)? Does it retry by itself? **Decided** — placeholders shaped like the cards while loading; on failure, a message in place of the figures with Try again (no automatic retry). |

A working dashboard also depends on the Accounts and Transactions modules (for its figures), and surfaces R12–R14 and C11.

### Accounts (chart of accounts)
*Not yet planned.*

### Transactions / Journal Entries
*Not yet planned.*

### Reports
*Not yet planned.*

### Settings
*Not yet planned.*

---

## Process

Once this is populated with every problem we can surface — from Ledger's own requirements and from how other frameworks have handled the same ground — each one gets worked through individually: question it, weigh the options, decide, *then* build. Nothing in this document should be read as a default to fall back on.

---

## Decision log

When a problem is settled, it is recorded here by ID — the decision, the options weighed, and why — and its row above is marked *Decided*.

### R1 — Component definition and mounting
*Decided 2026-10-08.*

**Definition shape.** Composition-API style: a plain object whose `setup()` returns the bindings its `template` uses.
- Weighed: an options object (`data`/`methods`, which needs plain data turned into signals behind the scenes); a plain function returning markup (needs JSX, which conflicts with the no-build-step stage); a class.
- Why: mirrors Vue's current dev flow, suits signals that are created once, works without a build step, and is a simple target for the later SFC compiler.

**Blueprint vs instance.** A definition is a reusable blueprint. Each use creates an instance, an internal class extending `Entity`, which owns that use's state, DOM and effects.
- Still to settle: the instance class's name, and the design of `Entity` itself (not in the codebase yet).

**Execution model.** `setup()` runs once per instance and is never re-run. Updates flow through the reactivity system (how is R3).
- Rejected: re-running the component on change and diffing its output (virtual DOM).

**`mount()` follows Vue's `app.mount()`:**
1. A string target is resolved with `querySelector`. If nothing matches, warn and do nothing.
2. An app mounts once. A second `mount()` warns and does nothing.
3. If the root definition has no `template`, the target's `innerHTML` becomes its template.
4. The target's existing content is cleared, the root instance is created, its `setup()` runs, and its DOM is inserted.
5. The target is marked as hosting the app (Vue sets `data-v-app` and removes `v-cloak`; Mana's names to match its `m-` prefix).
6. `mount()` returns the root instance's public surface, whose shape follows from later problems.

**`unmount()`** exists. It tears down the root instance, which must release its effects and listeners (R9), and empties the target. It warns if the app isn't mounted.

**Application vs component.** The `Application` owns what every component shares: the component registry (C1), app-wide provided state (C6) and error handling. Each of those arrives with its own problem; R1 only fixes where they live.

### R2 — Templates to DOM
*Decided 2026-10-08.*

**Syntax.** Vue-style HTML: `{{ }}` for text, plus special attributes using the `m-` prefix (`m-if`, `@submit`, `:disabled`). The exact attribute forms belong to R4–R8.

**Parser.** A custom parser, written in-house. No third-party packages for now; one gets introduced only when Wesley says so.
- Weighed: the browser's own parser via a `<template>` element (lowercases tag and attribute names, doesn't honour self-closing custom tags, moves elements such as a stray `<tr>`); `htmlparser2`.
- Why: Ledger leans on component tags (`<FormField />`), so case and self-closing tags must survive parsing.

**After parsing: interpret, with a cache.** A template string is parsed once into a tree, cached and keyed by the string itself. For each instance, the runtime walks that tree and builds a matching tree of `Entity` objects, each creating its own DOM and the effects that keep it current.
- Weighed: compiling the tree into a JavaScript function with `new Function` (hardest to learn and debug); cloning a static HTML skeleton per instance. Both remain possible later as faster ways of building the same `Entity` tree.
- Why the cache is keyed by the string: the root's inline template goes through the same path as a `template` option, `mount()` never writes onto the developer's definition object, and identical templates share one parsed tree.

**What this makes `Entity`.** One node in the runtime tree, mirroring the template's structure: element, text, component instance, conditional block, list block, fragment. Each owns its DOM nodes, its effects and its children, and knows how to insert itself and how to remove itself while cleaning up.

**Known limitation: inline root templates.** HTML read from the mount target has already been through the browser's parser, so it arrives lowercased, with self-closing tags nested incorrectly. Vue shares this limitation. Possible ways around it, still to decide: kebab-case component lookup (C1), and a `template: '#id'` form pointing at a `<script type="text/x-template">`, whose contents the browser leaves untouched. Template expressions rely on `new Function`, so a strict Content-Security-Policy would block them.

### R2 addendum — Parse-tree shape
*Decided 2026-10-09.*

The parser's output is plain data, not class instances, so it can be cached, inspected in tests, and later written straight into SFC compiler output as an object literal. Classes start at `Entity`.

```ts
type Template = TemplateNode[];
type TemplateNode = ElementNode | TextNode | InterpolationNode | CommentNode;

interface Location { start: number; end: number }   // offsets into the template string

interface ElementNode {
  type: 'element';
  name: string;                  // exactly as written: 'form', 'TextField'
  parameters: Parameter[];      // in source order
  children: TemplateNode[];
  location: Location;
}

type Parameter = AttributeParameter | DirectiveParameter;

interface AttributeParameter {
  type: 'attribute';
  name: string;                 // as written
  value: string | null;         // plain text, entities decoded; null when there's no value
  location: Location;
}

interface DirectiveParameter {
  type: 'directive';
  name: string;                 // 'if', 'for', 'model', 'bind', 'on', 'cloak'; ':' and '@' normalised to bind/on
  argument: string | null;      // 'disabled' in :disabled
  modifiers: string[];          // ['prevent'] in @submit.prevent
  value: Expression | null;     // null for m-else, m-cloak
  location: Location;
}

interface Expression {
  source: string;               // the code exactly as written, trimmed; a parsed form arrives with R10
}

interface TextNode          { type: 'text'; content: string; location: Location }
interface InterpolationNode { type: 'interpolation'; expression: Expression; location: Location }
interface CommentNode       { type: 'comment'; content: string; location: Location }
```

- **Parameters, not attributes.** An element's parameter list holds both attributes and directives, told apart by type. A directive's value is always an `Expression` (source code), never plain text.
- **Directive anatomy.** `m-name:argument.modifier="value"`. Any name starting with `m-`, `:` or `@` parses as a directive; the walker warns about unknown ones, leaving room for custom directives later.
- **Comments are kept** as their own nodes.
- **Whitespace is kept** exactly as written and left for the browser to handle.
- **Interpolations are their own nodes**, split out of the surrounding text.
- **Tag names are kept exactly as written** (revised 2026-10-09; the first version turned PascalCase into kebab-case and lowercased everything else). Case now carries meaning for C1's lookup order. Parameter names are kept as written too; prop casing is C2's call. A closing tag must match its opening tag's case exactly: `<TextField>…</textfield>` is a parse error, since case now decides whether a tag means a component or an element.
- **`<script>` and `<style>` are rejected** in templates with a clear error until the SFC stage.
- **Every node carries a location**, for error messages.
- **Scope for Auth:** void tags, self-closing tags, quoted and valueless attributes, a small set of entities (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&nbsp;`, numeric), `{{ }}` boundaries found at the next `}}`, and errors with positions for unclosed or mismatched tags. Not yet: unquoted attribute values, expressions containing `}}`.

### C1 (partial) — Lookup order
*Decided 2026-10-09; revised the same day.*

The tag's case decides the lookup order:
- **PascalCase** (`TextField`, `Button`) looks for a registered component first, then falls back to a native element.
- **Any other case** (`button`, `form`, `text-field`) looks for a native element first, then falls back to a component.

So `<Button>` is the component and `<button>` is the native element, and a `Button` component's own template can use `<button>` without resolving to itself.
- Weighed: components always first, with tag names normalised so `<Button>` and `<button>` became the same name (the first version, which made a component shadow every native tag of the same name, its own template included); native elements always first (Vue's order for lowercase HTML tags); requiring multi-word component names.

**What counts as a native element:** a tag the browser actually supports. Checked at runtime with `document.createElement(name) instanceof HTMLUnknownElement`: `false` means native. Verified in Chromium (2026-10-09):
- `button`, `section`, `header`, `b`, `template` → native; `foo`, `logo`, `textfield` → unknown.
- `createElement` lowercases its argument, so `Button` checks (and creates) `button`.
- Any hyphenated name (`text-field`) comes back as a plain `HTMLElement`, never unknown, because it's a valid custom-element name. So hyphenated names don't count as native by this check; they need their own rule.
- `svg` and `circle` come back unknown, because SVG lives in another namespace. SVG needs its own handling when it arrives.
- The check needs a DOM, so the SFC compiler can't use it at build time; it would need a list of tag names.

**Artefacts come first (2026-10-28).** The built-in components (`Component`, `Slot`, `Template`) are written like components, primarily in PascalCase (`<Slot />`, `<Template #action>`, `<Component :is>`), with kebab or lower case also accepted. They're matched by normalised name before anything else: then native elements, then components. So `<template>` and `<slot>` are always artefacts, and no component can be registered under their names. Directive hosts and the renderer compare artefacts by normalised name (`startTag.name`).

### R3 (partial) — The reactivity core
*Decided 2026-10-23.*

The concepts carry over from the earlier drafts: signals, effects, computed values, `ref` and `reactive`, all with Vue's API (`.value`). The internals are new. Running the old code on five cases showed a glitch (a diamond-shaped dependency gave an effect `b=4 c=3`), one effect run per write, stale subscriptions to branches no longer taken, an effect losing its own update, and `deactivate()` leaving the effect subscribed. The new design:
- **Dependencies are tracked in both directions,** and each effect run starts by unsubscribing from everything. So a branch that's no longer taken stops triggering, and `dispose()` takes effect at once.
- **Every observer records the version of each source it read.** It only re-runs if a version really changed, and a computed value's version only goes up when its result changes.
- **Computed values are lazy.** A change only marks them stale; they recalculate when read, and only if a source changed. That removes glitches and wasted work.
- **Effects are synchronous; microtask scheduling was weighed and rejected.** A write marks everything downstream first, then runs the queued effects before it returns. `batch()` holds the flush until the outermost batch ends, and event handlers are to be wrapped in `batch()` by `m-on`. An effect that writes what it reads runs again in the same flush, and a run limit stops infinite loops.
- **Ownership.** Effects, computed values and inner scopes belong to the `Scope` that was current when they were created. Disposing a scope disposes all of them, which is how components and `m-if` branches are to clean up (R9).
- **`reactive` is built from signals:** one per key, created when first read, plus one per object for its set of keys. Plain objects only; arrays, `Map` and `Set` wait for `m-for` (R7).
- **Components** (2026-10-23): `setup()` runs once, untracked, inside the component's own `Scope`, and its bindings go into the template's `RenderScope`. Unmounting disposes the scope, and with it every effect in the component's subtree.
- **Evaluator** (2026-10-23): `Evaluator.exec(node, environment)` walks a script tree. It has one evaluator per node type, and `ScriptEvaluatorMap` makes the table exhaustive.
  - Names are looked up in the component's bindings first, then in a fixed list of globals; an unknown name is `undefined`, with a warning. Refs unwrap when read, and the read is tracked.
  - Operators follow JavaScript's rules for converting values. A conditional only evaluates the branch that's taken.
  - Calls, assignments, functions and bodies run since R5 (see there).
  - String escapes are now decoded by the lexer.
- **Interpolation** (2026-10-23): `{{ }}` is the first live binding. `InterpolationEntity` owns an effect that evaluates the expression and writes its text node. The component's scope owns the effect too, and the entity disposes it on `unmount()`.
  - Values show as in Vue: `null` and `undefined` as nothing; arrays and plain objects as JSON; anything else through `String()`.
  - An expression that throws is reported and shows nothing; the rest of the page keeps working.
  - Template expressions evaluate to `unknown`, and each use narrows the value itself. `defineComponent` was first set aside here; it arrived with C2 to type `setup()`'s props, which doesn't change templates.
- The per-feature bindings are logged separately: `:attr` (R4), `@event` (R5), `m-if` (R6), `m-model` (R8, C4).

### R4 — Attribute bindings
*Decided 2026-10-24.*

`:name="value"` on an element is an effect, owned by the component's scope, that evaluates the value and applies it to the element. `ElementEntity` disposes its effects on `unmount()`. Static attributes are set first, in the constructor, so the element is complete before it's mounted.
- **Values follow Vue 3's rules** (`applyAttribute` in `internal/attribute.ts`):
  - `null` and `undefined` remove the attribute.
  - Boolean attributes (`disabled`, `hidden`, `required`, … in `BOOLEAN_ATTRIBUTES`): `false` removes the attribute; any other value adds it as `""`.
  - Everything else goes through `String()`. So `aria-busy`, `aria-invalid` and `spellcheck` keep `"false"`, which they need, and `0` is `"0"`.
- **Live properties.** `value`, `checked`, `selected`, `muted` and `indeterminate` are set as DOM properties, because once a user interacts, the attribute only holds the default. `value` turns `null` into `""`; the others become booleans. `m-model` (R8) builds on this.
- **`:class` and `:style`** merge with the written `class` and `style`. Which attributes merge, and how, is in `m-bind`'s definition (`attribute.merges`), not in the renderer (2026-10-24).
  - `:class` may be a string (split at spaces), an array (each item normalised, nested arrays included) or an object (the keys with truthy values). Written and bound classes add up.
  - `:style` may be a string (CSS text), an array (later items win), or an object: camelCase names become kebab-case (`fontSize` → `font-size`), custom properties (`--gap`) stay as written, a value may end in `!important`, and `null`, `undefined`, `false` and `""` are left out. The written declarations come first, so the bound ones win.
  - **Applied through the DOM APIs (2026-10-26).** Each merger is made once per element and changes only what differs from its last call: `classList.add/remove` for classes, `style.setProperty/removeProperty` for declarations. So classes and styles set by anything else stay (needed for transitions and `m-show` later), a written class stays when a binding turns it off, and a written declaration comes back when a binding stops setting it. The browser parses the CSS (through a throwaway element's style), so the attribute text is the browser's (`margin: 0px;`) and declarations it rejects are dropped.
  - Nothing left removes the attribute.
- **Typed sets (2026-10-25).** `BOOLEAN_ATTRIBUTES` and `LIVE_PROPERTIES` are built with `setOf()`, and `isMember()` narrows a name to their members, so the switch over live properties checks its cases and must cover every name (`unreachable`).
- **Errors.** Interpolation and bindings share `Evaluator.attempt(node, environment, context)`. If an expression throws, `console.error` reports `Couldn't evaluate …`, the value is `undefined` (so the attribute is removed), and the binding recovers once the expression works again.
- **Not yet:** on component tags, `:attr` passes a prop when the component declares one (C2); anything else waits for fallthrough (C10). Spread (`m-bind="object"`) warns and does nothing. `m-bind` now requires a value, so `:name` alone is a parse error.
- Verified with 32 checks against the real Ledger templates (jsdom).

### R5 — Event handling
*Decided 2026-10-23.*

An `m-on` value is an expression when it is one (`@submit="submit"`). Otherwise it's function-body code: statements separated by `;`, with a trailing `;` and empty statements allowed (`@click="revealed = !revealed;"`).
- **Parsing.** The directive definition declares `syntax: "body"`. The parser reads the value as body code; if that's exactly one statement with no `;`, the value is that expression, and otherwise it's a `ScriptBody` holding one expression per statement.
- **Still to come:** declarations, `if`, `return` and blocks, the other parts of function-body code. In real JavaScript, a `{` that opens a statement starts a block; the parser currently reads it as an object literal.

*Update 2026-10-24 — listeners (as built).* `ElementEntity` adds one listener per `@event`, removed on `unmount()` (an `AbortController` per element). What the handler does is described by `m-on`'s definition:
- **`handler.calls`:** a value of one of these node types names the handler (`@submit="submit"`, `@focus="obj.method"`, `@click="e => …"`, a function expression), which is called with the event; a member keeps its object as `this`. Anything else runs as a statement (`@click="open = !open"`, or a body), with the event in scope as `handler.event`: `$event`.
- **`modifiers`** is now a record in every definition, saying what each modifier does: `option` (`capture`, `once`, `passive`) goes to `addEventListener`, and a `guard` (`prevent`, `self`, `stop`, in `internal/event.ts`) runs before the handler, in the order written, so `.prevent.self` prevents a child's event and `.self.prevent` doesn't. A value is optional: `@submit.prevent` alone only prevents.
- **Every handler runs untracked, inside `batch()`,** so its writes update the page once. A handler that throws is reported (`Couldn't run @click="boom()"`), and so is a promise it returns that rejects later (`@submit="submit" failed`).
- **The evaluator runs everything the parser reads.** Calls (a member call keeps `this`; a non-function throws `submit isn't a function (at 1).`), and so calls work in bindings too, with what they read tracked. Assignments: a ref from `setup()` is written through `.value`, a member through its object (reactive or not); assigning to a non-ref binding (a computed value, a plain function) or an unknown name throws. Function and arrow function values become real closures; each call gets its parameters as local names. Bodies run their statements in order and give nothing (no `return` yet).
- **`Environment` has local names** (`extend(locals)`): function parameters and `$event`, later `m-for`'s item. They shadow the component's bindings and never unwrap refs.
- **Not yet:** `m-on="{ … }"` (warns), key modifiers (C8), `@event` on component tags (C3).
- Verified with 27 checks in jsdom, including the sign-in form.

### R6 — Conditional rendering
*Decided 2026-10-24.*

`m-if`, `m-else-if` and `m-else` work as in Vue: the first branch whose test is truthy is shown (`m-else` always passes), or none.
- **The three share the `selection` group** in `DEFINITIONS`, which is how the parser finds a tag's branch directive.
- **Grouping happens in the parser.** Once the template is parsed, `TemplateStage` groups each `m-if` tag with the `m-else-if` / `m-else` tags right after it into a `conditional` node (`branches: { directive, tag }[]`, spanning the first branch to the last). The renderer just builds it.
- **Between branches** only whitespace and comments may sit. They belong to no branch, so they're dropped. Any other text or a `{{ }}` ends the chain. (Vue drops the whitespace and, in development, moves the comments into the next branch.)
- **Errors:** an `m-else` or `m-else-if` with no chain before it (`m-else at 2 doesn't follow an m-if or m-else-if.`), anything after an `m-else`, two branch directives on one tag (`m-else at 11 can't share a tag with m-if.`, from the `selection` group), a value on `m-else`, no value on `m-else-if`.
- **Anchor.** Each chain leaves an empty `<!--m-if-->` comment in the DOM, and the shown branch goes in just before it, so a hidden chain keeps its place among its siblings. It stays even while a branch is shown, which keeps working once a branch can have several root nodes. (Vue only leaves its comment while nothing is shown.)
- **Switching.** `ConditionalEntity` owns one effect that reads the tests in order, up to the one that passes. It rebuilds only when a different branch passes, so a value that changes but stays truthy rebuilds nothing. A test that throws is reported and counts as false.
- **Branch lifecycle.** A branch is built fresh each time it's shown, untracked, inside a `Scope` of its own. Hiding it unmounts it and disposes the scope, which stops everything it created, including child components (whose `setup()` runs again when the branch comes back). Nothing is cached, as in Vue without `<KeepAlive>`.
- **Reactivity changes this needed:**
  - An `Effect` runs every time inside the scope it was created in, so a branch built during a flush belongs to the component, not to whichever scope happened to be current.
  - A `Scope` or `Effect` disposed on its own leaves its parent scope (`own()` now returns the scope that adopted the item), so toggling doesn't pile up dead scopes.
- **Not yet:** `m-if` on `<template>` (artefacts aren't built yet), and `m-if` together with `m-for` (R7).
- Verified with 39 checks (parsing, the Ledger templates, switching, scopes) in jsdom.

### C2 — Props
*Decided 2026-10-24.*

Close to Vue. A component declares `props` with Vue's object form; the parent passes them on the tag.
- **Declaration:** `props: { label: { type: String, required: true }, disabled: { type: Boolean, default: false } }`. `type` is a class (`String`, `Number`, `Boolean`, `Array`, `Object`, `Function`, `Date`, any class, `Symbol`, `BigInt`) or a list of them; checks live in `internal/prop.ts`.
- **Matching:** declared names are camelCase; `placeholder-text` and `:placeholder-text` pass `placeholderText` (currently through `normaliseDirectiveSegment`).
- **Values:** a plain attribute gives text; `:prop="expr"` is an effect that evaluates the expression in the parent's environment, so it stays live (it belongs to the child's scope and stops when the child unmounts); a prop that isn't passed (or is undefined) takes its default. A default given as a function is called, once per instance, unless the prop's type is `Function`. A Boolean prop is `true` for a bare attribute and `false` when absent; with `[String, Boolean]`, `""` stays a string.
- **Problems are warnings, as in Vue:** `The prop "count" expects Number, but got the string "3".`, `The required prop "need" is missing.` null and undefined only fail a required prop.
- **In the child:** each prop is a signal behind a getter on a frozen object, so reads are tracked and nothing can assign: `setup()` gets a `TypeError`, a template gets `Can't assign to "label": props are read-only`. `setup(props)` receives them, and the template sees them directly, after `setup()`'s bindings (a binding of the same name wins).
- **Anything else on the tag** (undeclared attributes, `@event`) waits for C10 and C3. `m-model` fills a prop too (C4).
- **Typing: `defineComponent()`.** TypeScript only infers a type from an argument at a call, so this identity function is how a declaration types `setup()`'s parameter: `PropsOf<TProps>` maps each prop to its value type (`String` → `string`, any class → its instances, several → a union), required only when it's required, has a default, or is Boolean; the rest may be `undefined`. Weighed: `satisfies Component<Props>` with the props type written by hand (written twice), and a separate props constant with `PropsOf<typeof props>` (two declarations). `Component.setup` is declared as a method, so a defined component (whose `setup()` takes its own props type) is still a `Component`.
- Verified with 27 checks against the real `Button`, `TextField` and `AppLogo`, plus a type test of `PropsOf` under TypeScript 6 and 7.

### R8 — Native form controls
*Decided 2026-10-24.*

`m-model="target"` on `<input>`, `<textarea>` or `<select>`: an effect shows the target's value in the control, and the control's event writes the new value back, untracked and inside `batch()` (`Evaluator.assign`, shared with assignments, so a member target writes through its object). A failure is reported: `Couldn't update m-model="plain": … only a ref from setup() can be assigned`.
- **Described by the table.** `m-model`'s definition has `control: formControl` (`internal/control.ts`), which gives an element's behaviour: text inputs and textareas (`input`, the text), checkboxes (`change`; a boolean, or membership of their own value in an array or `Set`, written as a new one), radios (`change`; checked when the model equals their value) and selects (`change`; the value, or an array with `multiple`). It's worked out again on every update, so a bound `:type` can change the kind, as TextField's password toggle does.
- **Modifiers**, also in the table: `.lazy` (`event: "change"` instead of `input`), `.trim` and `.number` (`transform`, applied in the order written to text and select values). `DirectiveModifier` gained `event` and `transform`.
- **Text** is only written when it differs, so typing doesn't move the caret, and while an input method is composing, updates wait for `compositionend`, as in Vue.
- **Order on an element:** children are now built and placed inside the element in its constructor, and `m-model` applies last, so a select has its options and a bound `:type` is set first. `mount()` only inserts the finished element.
- **Not yet:** `:true-value` / `:false-value`, and non-string values for options, checkboxes and radios (they'd need `:value` to keep the original value); re-syncing a select when its options change (with `m-for`, R7).

### C4 — `m-model` on components
*Decided 2026-10-24.*

A linked prop, like Vue 3.4's `defineModel`, without events (C3). `m-model="name"` fills the `modelValue` prop (`m-model:title` fills `title`): reading it reads `name` like `:prop` would, and writing it, from the child's template (`<input m-model="modelValue">`) or `setup()` (`props.modelValue = …`), writes `name` in the parent. It's the only prop with a setter; `Environment.assign` tries the setter, so other props still give `props are read-only`. A component that doesn't declare the prop gets a warning: `m-model="name" needs the component to declare a "modelValue" prop`.
- Weighed: Vue's `modelValue` prop plus an `update:modelValue` event (needs C3, and a computed with a setter in every component).
- **Typing:** `PropsOf` still makes every prop read-only, so writing the model prop in `setup()` is a type error; a `model: true` option on the prop could make it writable when needed.
- Verified with 45 checks (every control, the modifiers, composition, components, and the sign-in page end to end).

### C10 — Attribute fallthrough
*Decided 2026-10-24.*

Vue 3's rules. Everything on a component's tag that isn't a declared prop passes on to its root: plain attributes, `:name` bindings and `@event` listeners (events the component emits will be held back with C3). `m-model` always belongs to the component; custom directives aren't passed on yet.
- **Where:** the single root (whitespace and comments aside); with an `m-if` root, whichever branch is shown; a component root passes them on again, so a chain of roots works, and what an outer tag passes on can fill an inner root's props (the outer tag wins). With several roots nothing is passed on, with a warning (`<Two> has no single root, so id, @click on its tag can't be passed on (C10).`), unless the component sets `inheritAttrs: false`, which turns fallthrough off.
- **Scope:** what passes on keeps the scope it was written in (`InheritedParameters { parameters, scope }`), so a binding on the tag is evaluated in the parent and stays live. `Renderer.root()` builds a component's template and hands the groups to its root; every entity builder takes an `inherited` argument.
- **Merging,** in `ElementEntity`: each attribute's sources are gathered by name, the element's own tag first, then each component it's the root of. For most attributes the last source wins, so a component's tag overrides its template; where `m-bind`'s definition merges an attribute (`class`, `style`), every source counts, in order, in one effect. Listeners from every source run.
- **`$attrs`** (and `attrs` in setup's context) arrived with the loose ends, below.
- Verified with 17 checks.

### C3 — Component events
*Decided 2026-10-24.*

As in Vue: a component declares `emits: ["close", "itemPicked"]`, and `setup(props, { emit })` (or `$emit` in its template) calls the listeners on its tag (`@close="open = false"`, `@item-picked="choose"`).
- **Names** match across kebab-case and camelCase on both sides (`@item-picked` hears `emit("itemPicked")` and `emit("item-picked")`).
- **Handlers** follow `m-on`'s rules (now `Evaluator.handle(node, args, environment, context)`, shared with DOM listeners): a named handler gets everything emitted, a statement gets the first value as `$event`; each runs in the parent's scope, untracked, in one `batch()`, with failures reported. `.once` applies; the other modifiers are about DOM events and warn.
- **With fallthrough (C10):** a listener for a declared event stays with the component; an undeclared one passes on to the root as a DOM listener; a listener on an outer tag reaches an inner root component that declares the event. Emitting an undeclared event still reaches matching listeners, with a warning; after unmount, emit() reaches nobody.
- **Typing:** `defineComponent()` has a second const type parameter for `emits`, so `emit()` only takes declared names (`SetupContext<TEvent>`), and a component that declares none can't emit.
- **Not yet:** names with a colon (`@update:title`), the object form of `emits` with validators, `attrs` in the setup context.
- Verified with 12 checks and a type test.

### C9 — Slots
*Decided 2026-10-24.*

As in Vue. `<slot>` and `<template>` are artefacts (exact lowercase names, `ARTEFACT_TAGS`): `<slot name="…">` is where a component's template shows the content its tag gave it ("default" when unnamed), with its own children as the fallback; `<template>` is a group with no element of its own (so `<template m-if>` and `<template m-for>` work).
- **Giving content:** `<template #name>` (`m-slot:name`, `#` is an alias in the table) directly inside a component's tag fills that slot; everything else (whitespace and comments aside) fills the default one. Content is built where its `<slot>` stands, in the scope it was written in, and stays live.
- **Scoped slots:** a slot's other attributes are its props (`<slot :value="row">`, then `<template #item="slot">{{ slot.value }}</template>`), a reactive object kept in step; `m-slot="box"` on the component's own tag names the default slot's props. `$slots` and `slots` in setup say which slots have content. `RenderScope.slots` carries a component's slot content.
- **Errors:** `<template #a>` not directly inside a component's tag, `#a` on an element, `#a="p"` on a component's own tag, props that aren't a name. Warnings: a slot given content twice, loose content beside `<template #default>`.
- **Not yet:** destructured slot props; a bare `<template m-slot>` (use `#default`).
- Verified with 22 checks; TextField's `action` slot holds "Forgot password?".

### R7 — Lists
*Decided 2026-10-24.*

- **Reactive arrays, Maps and Sets** (`internal/reactive.ts`). Arrays use per-key signals like objects; writing methods (`push`, `splice`, `sort`…) run untracked, in one batch (an effect that pushes doesn't depend on `length`); a write that changes the length notifies `length` and the removed indices; `includes`/`indexOf` also find raw objects. Maps and Sets have every method replaced by a tracking one (`get`/`has` by key, `size` and loops by collection), with values coming out reactive. Raw values are stored, never proxies (`toRaw`).
- **`m-for="item in list"`**, `(item, index)`, `(value, key, index)`, `in` or `of`: `syntax: "iteration"` in the table, read by the stage into a `ScriptIteration`. It loops over arrays, Maps, Sets and other iterables, strings, numbers (1 to n) and plain objects (`iterationEntries`).
- **Rows** (`ListEntity`, named `ForEntity` until 2026-10-27): one effect reads the list and brings the rows in line, matched by `:key` (or index). A row whose key remains with the same named values keeps its DOM and state and is moved; others are built fresh in a scope of their own. `key` is reserved in `m-bind`'s definition (never on an element, a prop or a root). Duplicate keys warn. A row that names the index is rebuilt when its index changes (row names are plain values).
- **With other features:** `m-if` with `m-for` decides the branch first (as in Vue 3); `<template m-for>`; components in a loop; an `m-for` root counts as several roots; a select shows its value again when an `m-for` over its options changes (a MutationObserver).
- Verified with 50 checks.

### Loose ends
*Decided 2026-10-24.*

- **Spread `m-bind="object"`:** on an element, the keys become attributes, in the order written (the last value wins, `class`/`style` add up), names that drop out are removed, and `onClick`-style function keys are listeners; one effect handles an element with a spread. On a component, a spread fills declared props (the last source wins) and its other keys fall through, minus the props (`omit`).
- **`$attrs`** and `attrs` in setup's context: everything the tag passes on (attributes, bindings, spread keys, listeners as `onFocus` functions), kept current, so `inheritAttrs: false` with `<input m-bind="$attrs">` works.
- **`m-on="{ click: open }"`** on an element: listeners kept in step with the object; modifiers don't apply (as in Vue). `Evaluator.safely()` runs listeners given as functions.
- **Dynamic arguments** `:[name]`, `@[event]`, `#[slot]`: the lexer reads the bracketed expression (up to its `]`); a dynamic argument counts as an argument for the table's rules and never as a repeat. On an element, `:[name]` is a fallback (only sets a name nothing else sets); `@[event]` moves its listener; on a component they fill props, are matched when emitting, pick a slot (worked out once).
- **Modifiers (C8),** in `m-on`'s definition: keys (`.enter`, `.tab`, `.delete`, `.esc`, `.space`, `.up`, `.down`), system keys (`.ctrl`, `.alt`, `.shift`, `.meta`, `.exact`), mouse buttons (`.left`, `.middle`, `.right`, which are arrow keys for key events), and any key in kebab-case through `anyModifier`. Guards get the modifiers written.
- **Control values (R8):** `:true-value`/`:false-value` (not shown on the element), and a bound `:value` kept as it is for checkboxes, radios and options, compared with `looseEqual`, so they can stand for numbers or objects.
- **`model: true`** on a prop makes it writable in `PropsOf`; without m-model it keeps its own value, like `defineModel()`.
- Verified with 20 + 31 checks and type tests.

### C5 / C6 — Routing, step 1: provide/inject and dynamic components
*Decided 2026-10-27.*

- **Where the router lives:** in mana's core, in a `src/router/` main folder, exported next to `createApp`; it can be extracted to its own package later. **URLs:** the History API (`/register`); Vite already falls back to `index.html`, and a production host needs the same rule. **Access:** provide/inject. **Rendering:** `<router-view>` is built on `<component :is>`.
- **provide/inject** (`internal/injection.ts`): `injectionKey<T>(description)` makes a typed key that stores its own values (a `WeakMap<Scope, T>`), so `inject()` returns a `T` without a cast; string keys aren't supported. `provide(key, value)` stores under the current scope; `inject(key, fallback?)` looks from the current scope up through `Scope.parent` to the app, so components built later (m-if, m-for) and slot content find their providers. A component sees what it provided itself (unlike Vue). Missing keys give the fallback, or `undefined` with a warning; both warn outside `setup()`.
- **The app** has a scope of its own, made outside any current scope: `app.provide()` stores there and the root component is created in it. `app.use(plugin)` calls `plugin.install(app)` once (`ApplicationPlugin`).
- **`<component :is>`** (`DynamicEntity`, an artefact): `is` follows C1's rules — an HTML tag's name is that element, any other name a component (local, then app-wide), a definition is used as it is, `null` renders nothing, an unknown name renders an element with a warning. It rebuilds only when `is` names something else, keeps an anchor comment, and builds each target in a scope of its own. Its other parameters and children go to the target (props, listeners, fallthrough, slots, `<template #name>` inside it). As a component's single root, it passes the component's attributes on.
- **Typed artefacts:** `ARTEFACT_TAGS` is built with `setOf()`, and the renderer's artefact builder switches over it (`isMember`, `unreachable`).
- Verified with 25 checks (`dynamic.mjs`) and every earlier suite.

### C5 — Routing, steps 2 and 3: the router and its guards
*Decided 2026-10-28.*

- **Router** (`src/router/Router.ts`, an app plugin): routes are `{ path, component, meta? }`; a path has plain segments, `:name` segments (decoded into `params`), or is `*` on its own; routes are tried in the order written, and a trailing slash still matches. The current location is a signal; `router.route` (and `useRoute()`) is a read-only proxy over it. `push`/`replace` resolve to whether the router moved; `back`/`forward`/`go` use the browser's history; `resolve(target)` works out a target without going there (keeping only the path, so a `?redirect` can't leave the site). `install()` provides the router, registers `RouterView` and `RouterLink`, follows popstate, and makes the first navigation through the guards; `<RouterView>` shows nothing until it settles (`router.isReady()`).
- **`<RouterView>`** is `<Component :is="route.matched?.component" />`; attributes on it pass on to the page, and the same component on two routes is kept. **`<RouterLink to>`** is a real `<a href>`; modified clicks, other buttons and `target="_blank"` are left to the browser; `router-link-active`, `router-link-exact-active` and `aria-current="page"`; `replace` prop.
- **Guards:** `router.beforeEach(guard)` returns a remover. A guard gets `(to, from)` and returns nothing/`true` (continue), `false` (cancel) or a target (redirect, guards run again), possibly as a promise. Guards run through `app.runWithContext()`, so `inject()` works in them. A newer navigation overtakes one still waiting; 10 redirects cancel with a warning; a throwing guard cancels with an error; a cancelled back/forward puts the URL back. Navigation is always asynchronous.
- **Ledger:** the session (A8) is app-level state provided in `main.ts`; one guard reads `to.meta.signedIn` / `signedOut`.
- Verified with 34 router checks, 11 end-to-end Ledger checks, and every earlier suite.

### C6 — Stores, step 1
*Decided 2026-10-28.*

- **Shape:** `defineStore(id, setup)`, setup-style only: refs and reactive objects are the state, computed values the getters, functions the actions. It returns `useX()`, which works where `inject()` does (setup(), guards, another store's setup) and throws elsewhere.
- **Registry:** `createStores()` makes a `StoreRegistry`, installed with `app.use()`; one per app. Each store is built on first use, in a scope inside the app's (so it can inject, use other stores, and its effects live as long as the app); two different stores can't share a name.
- **Writes (revised 2026-10-28):** at first only a store's own actions could write; Wesley chose to leave encapsulation to the developer. Outside, refs read as values and setting one sets the ref; reactive objects come back as they are (their insides can be changed); computed values, actions and non-ref objects can't be replaced (warned, with the reason). A store keeps state to itself by handing out `computed()` or `readonly()` views. `Store<T>` makes ref keys writable and the rest read-only. `readonly()`/`isReadonly()` (deep: objects, arrays, Maps, Sets) are public.
- **`$id`, `$reset()`:** reset disposes the store's scope, runs setup again and bumps a version signal so readers follow; actions are stable wrappers, so one taken out survives a reset. `$`-names are Mana's (warned and hidden).
- **Ledger:** `src/stores/session.ts` (`user` handed out as a computed value, so only `signIn`/`signOut` change it, A8; `signedIn`); `main.ts` installs `createStores()`.
- Verified with 17 checks (`store.mjs`), a type test, and the Ledger end-to-end test.

### C6 — Stores, step 2: subscriptions
*Decided 2026-10-28.*

- **`$subscribe(callback)`:** called with the state (refs as values and objects; no computed values or actions) after every change, at any depth, `$reset()` included; an effect reads it all through `traverse()` (`internal/reactive.ts`), its first run only reading. The callback runs untracked; a throw is reported. Effects are synchronous, so an action that writes twice calls back twice.
- **`$onAction(callback)`:** before each action, with `{ name, args, after, onError }`; `after` gets the result (an async action's once it resolves), `onError` the throw or rejection; the caller still gets the same result or error. A throwing listener is reported.
- Both return a stop function, and stop with the component or store they were called in (the effect, or a disposable, belongs to that scope).
- **Types:** `StoreApi<T>`, `StoreState<T>` (no computed values or actions), `StoreActionName<T>`, `StoreActionContext`.
- Verified with 14 more checks (32 in `store.mjs`) and a type test.

### C6 — Stores, step 3: persistence and private bindings
*Decided 2026-10-28.*

- **`persist`** is an option on `defineStore(id, setup, { persist })`: `true`, or `{ storage, key, pick, serialize, deserialize }`. Storage is `"local"` (default), `"session"` or any `getItem`/`setItem` object; the key defaults to `mana:<id>`; `pick` names the state to keep (typed to state names). The saved state is put back when the store is built (a ref is set; a reactive object, array, Map or Set keeps its identity and has its contents replaced), then a `$subscribe` in the app's scope saves after every change (a `$reset()` saves the fresh state). JSON by default; a picked Map, Set, Date or class instance without `serialize`/`deserialize` warns once. Missing or refusing storage, unreadable or ill-fitting saved data all warn, and the store carries on in memory (`internal/persistence.ts`).
- **Private bindings:** a name starting with `_` is the store's own. `useX()` doesn't show it (reading gives nothing, setting warns "is private to the store", `Object.keys` leaves it out), but it's still state for `$subscribe()` and persistence. Types: `StoreKey` (what's shown) and `StoreStateKey` (state names, private included).
- **Ledger:** the session returns `_user` (private) and persists it in sessionStorage, so a reload in the same tab stays signed in.
- Verified with 12 persistence checks (`persist.mjs`), 3 more store checks, 2 more Ledger checks (13), and type tests.

### C6 — Stores, step 4: console tools
*Decided 2026-10-29.*

- `__MANA__.stores()` logs each app's stores (labelled by mount target) with `state` and `getters`, and returns the snapshots by name (the first app's when two share a name). `StoreInstance.inspect()` makes them once: plain copies an effect in the app's scope keeps current (resets included), behind proxies; setting a ref's key sets the store, private ones included; replacing an object or setting a getter warns.
- `StoreRegistry` registers itself with the console tools on install, so `__MANA__` is on the page before the app mounts; `app.target` gives the mount target.
- Verified with 10 checks (`devstores.mjs`).

### C6 — App events (step 5)
*Decided 2026-10-29.*

- Vue 3 dropped Vue 2's instance event API (`$on`, `$off`, `$once`), so a bus is Mana's own. `EventBus` lives in its own main folder (`src/event/`, `#event`) and is an app plugin, like the store registry (revised 2026-10-29): `createEvents()` makes one, `app.use(bus)` provides it (one app per bus), and the code that creates the app keeps it to listen. `useEvents()` gives it where inject() works — keep it and use it later (actions, handlers); without the plugin it throws.
- Events are typed keys: `eventKey<[user: User]>("signedOut")`; each key keeps its listeners per bus, so emit's payload and listeners' parameters are checked without casts.
- `on`/`once` return a stop function and are removed with the component or store they were called in; `off(key, listener)`; `emit` runs listeners in order, reporting one that throws.
- **Ledger:** `src/events.ts` (`SIGNED_OUT`); the session store emits it from `signOut()`; `main.ts` installs `createEvents()` and sends the user to `/login` on it, so Home's button just calls `signOut()`.
- Verified with 9 checks (`bus.mjs`), a type test, and the Ledger end-to-end test.

### C7 — Teleport
*Decided 2026-10-29.*

- `<Teleport to="body">` (also `:to`, `disabled`/`:disabled`) is an artefact (`TeleportEntity`): its children render at the end of the target (a selector or an element) while staying part of the component that wrote them — bindings, scope, provide/inject, listeners — and go with it. An empty comment marks its place; `disabled` renders in place; changing `to` or `disabled` moves the children; a missing target renders in place with a warning (the target must exist when the Teleport mounts, as in Vue).
- **Ledger (A4):** a toast store (`error`, `dismiss`, `clear`; cleared on navigation) and `ToastHost` in App, teleported to `<body>`. Non-field rejections are toasts; field ones stay on the field.
- Verified with 11 checks (`teleport.mjs`) and the Ledger end-to-end tests.

### R14 — Lifecycle hooks
*Decided 2026-10-31.*

- `onMounted(callback)` and `onUnmounted(callback)`, called in `setup()` (elsewhere they warn and do nothing). `collectHooks()` (`internal/lifecycle.ts`) gathers a setup's hooks onto its component.
- **Mounted** runs once the component's DOM is in the page: `Entity.settle()` runs pending mounted hooks innermost first, called after `app.mount()`, and when `m-if`, `m-for` or `<Component :is>` builds something new. **Unmounted** runs when the component goes.
- A store's setup collects no hooks (`collectHooks(null, …)`), so a store built in a component's setup doesn't tie itself to that component.
- Verified with 9 checks (`lifecycle.mjs`).

### R12 — Loading a page's data
*Decided 2026-10-31.*

- `resource(fetcher)` (`reactivity/Resource.ts`): reactive `data` (the last answer), `loading` and `error`, and `reload()`. It fetches now, and again when something the fetcher read before its first `await` changes (a period, a route param).
- Only the latest request counts: an answer that arrives after a newer request started, or after its scope has gone, is ignored. While a new request is in flight, `data` keeps the last answer, so a page can keep showing figures while it refreshes.
- Async orchestration beyond that (caching, retries) stays in userland.
- Verified with 13 checks (`resource.mjs`).

### R13 — SVG
*Decided 2026-10-31; revised 2026-11-01.*

- `<svg>` is created with `createElementNS`, and so is every SVG element inside it; the render scope carries `svg`, components inside an `<svg>` inherit it, and `<foreignObject>` switches its children back to HTML. `<Component :is>` accepts SVG tags.
- *Revised 2026-11-01 (Wesley):* "inside an `<svg>`, everything is SVG" was too loose. `SVG_TAGS` (`internal/element.ts`, built with `setOf()`) lists the SVG 2 elements in their own case (`clipPath`, `linearGradient`, `feGaussianBlur`…); `isSvgTag(tag, insideSvg)` is `svg` anywhere, or a listed name inside an `<svg>`. Anything else inside one is an HTML element, and an unregistered tag warns that it isn't an SVG element or a registered component.
- Verified with 11 checks (`svg.mjs`).

### C11 — Nested routes and the current section
*Decided 2026-10-31.*

- A route can have `children`: their paths continue the parent's (`""` is the parent's own path; one starting with `/` stands alone), and children are tried before their parent. `compileRoutes()` flattens the tree; each compiled route keeps its `chain`, outermost first.
- `<RouterView>` shows the chain by depth: each one injects its depth and provides the next, so a layout's nested `<RouterView>` shows the child, and the layout (and its state) stays while the child changes.
- `route.chain`, and `route.meta` merged down the chain, the innermost winning.
- `router-link-active` by path prefix (`isActivePath`): `/accounts` is active on `/accounts/42`; `/` only on itself. `router-link-exact-active` and `aria-current` stay exact.
- **Ledger:** the signed-in pages are children of `AppLayout`, which renders a nested `<RouterView>` instead of each page wrapping itself.
- Verified with 10 checks (`nested.mjs`).

### C5 — Routing, step 4: Laravel-style routes
*Decided 2026-11-01.* Wesley chose Laravel's route format over Vue's; route objects with `children` stay.

- **Params:** `{id}`, and `{id?}` for one that may be left out (`/reports/{year?}` matches `/reports` and `/reports/2026`; a missing param is absent from `params`, not `""`). A param is a whole segment. `:id` throws, pointing at `{id}`; a param named twice throws. `*` stays for "not found".
- **`where`:** `{ id: "\\d+" }`, regular expressions as strings, as in Laravel's `->where()`; applies to the children's params too (theirs winning). `".*"` lets a last param take slashes. Each param is captured by a named group, so a constraint's own groups don't shift the others. A constraint that isn't a regex throws; one naming a param no route has warns.
- **Names:** `name` on a route; `router.url(name, params)` builds the path as Laravel's `route()` does — a missing required param, or one that breaks its constraint, throws; a missing optional one drops its segment; params the path doesn't have go in the query string. `push({ name, params, query, hash })`, `<RouterLink :to="{ name, params }">` (checked by `routeTarget()`, no casts), `route.name`. Two routes with one name warn.
- **Middleware:** `router.middleware(name, handler)` (returns a remover); routes list `middleware: "auth"` or `["auth", "role:admin,owner"]` — parameters after `:` reach the handler. It runs after the `beforeEach()` guards, outermost first, each entry once, and answers as a guard does. Middleware that isn't registered cancels the navigation with an error, rather than skipping its check.
- **Ledger:** routes are named with Laravel's own auth names (`login`, `register`, `password.request`, `password.reset`, `verification.verify`), the signed-in page is `dashboard`, and `auth`/`guest` middleware replace the `signedIn`/`signedOut` meta and the guard. Redirects in code go by name; template links still use paths.
- Verified with 33 checks (`laravel.mjs`), the updated router, nested and Ledger suites, and every earlier suite.

### Dashboard — as built
*Built 2026-11-01, in six steps, from the dashboard wireframe.*

- **Layout (D1):** `AppLayout` puts a sidebar beside its nested `<RouterView>`; links go by route name and mark the current section by prefix. Under 640px the sidebar is a drawer behind a Menu button (`aria-expanded`), closed by navigating. The other sections (`accounts.index`, `transactions.index`, `transactions.create`, `transactions.show`, `reports.index`, `settings`) share a placeholder view.
- **Data:** one stub call, `api.dashboard(period)`, loaded with `resource()`; amounts in the currency's minor units, so sums stay exact. The first load shows placeholders; a period change keeps the last figures, dimmed and busy; a failure shows a message with Try again in place (D10). `api.stub.failDashboard` simulates the failure.
- **Figures (D2–D4):** this month, quarter or year (radios with `m-model`), each figure against the period before. `format.ts` writes money (`GH₵ 42,318.75`, a real minus for money out), changes (`▲ 12.4% vs last month`), dates and months.
- **Chart (D6):** `chart.ts` works out a bar chart's geometry (a tidy scale, gridlines, a titled bar per series per month), and the page draws it as SVG in its own template (C12 keeps it from being a component). `useMediaQuery()` draws it narrower on phones.
- **Owed (D7)** and **recent transactions (D8):** the receivable and payable balances; the five latest entries in a table, each description opening its entry (`transactions/{id}`, `where: { id: "\\d+" }`).
- **First run (D9):** an organization with no entries sees a checklist instead (confirm the email, review the chart of accounts, record the first transaction), without the period switch. The stub treats a registered account, or one whose email starts with "new", as new.
- **Currency (D5):** a Currency field on Create account (`CURRENCIES`, cedis by default); the user and the stub's organization keep it, and the dashboard shows the organization's currency.
- Verified with `ledger-layout` (10), `ledger-dashboard` (23), `ledger-setup` (13), `ledger-pages` (29) and the other Ledger suites, and screenshots at desktop and phone widths.
### C1 (rest) — Registration and resolution
*Decided 2026-10-23.*

- **Where components are registered.** Both places, as in Vue. A definition lists the components its template uses (`components: { TextField }`), and the app can register components for every template (`app.component("TextField", TextField)`). Local registrations are checked first, then app-wide ones.
- **How `text-field` finds `TextField`.** Registrations are stored under their normalised name (`normaliseTag`), which is the same key a tag's `name` already carries. So `<TextField>` and `<text-field>` both find it.
- **Unregistered component tags.** The tag is built as an element. A PascalCase tag with a native counterpart (`<Button>` → `<button>`) does this silently; anything else warns first. This keeps web components and custom elements working, so they need no rule of their own.
- **Where resolution happens.** In the renderer, not the parser: the parsed tree is cached and shared, but the registry belongs to whoever uses the template. Each component instance builds its template in a `RenderScope` of its own. An element's children use the scope of the template they're written in.
- **Parameters and children on a component tag.** Kept on the instance, unused, until props (C2), slots (C9) and attribute fallthrough (C10).

### Directive rules (lexer)
*Decided 2026-10-15.*

Built-in directives only; custom directives come later. One `directive` reader splits the anatomy (`m-name:argument.modifier="value"`, plus the `:` and `@` shorthands for `m-bind` and `m-on`) and hands off to a definition per directive. Each definition states what the directive accepts and can refine the token (`m-for` splits `item in list`). The reader sits before `attribute` in the lexer's list.
- Weighed: one reader and token type per directive (precise types, repeated splitting code); one generic token checked against a table of rules (compact, loose types, no home for `m-for`'s grammar).

Constraints live at three levels: the parameter's own text (lexer), the whole element (stage, when the tag closes), and neighbouring elements such as `m-else` following `m-if` (stage; what may sit between them is still R6).

| Directive | Argument | Value | Modifiers |
|---|---|---|---|
| `m-if`, `m-else-if` | none | required | none |
| `m-else` | none | none | none |
| `m-for` | none | required: `item in list` or `(item, index) in list` | none |
| `m-model` | optional on components, forbidden on elements | required: an identifier or member expression | open: `.trim` / `.number`, or none yet |
| `m-bind` / `:` | optional: a name, `:[name]` (dynamic, a fallback), or none to spread an object | required | none |
| `m-on` / `@` | optional: an event, `@[event]` (dynamic), or none with an object of listeners | optional, so `@submit.prevent` works alone | event, key, system-key and mouse modifiers, and any key in kebab-case (C8) |
| `m-cloak` | none | none | none |

Still open: whether an unknown `m-…` name is a lexer error or parses as a directive with a warning, as the parse-tree rules first said.

*Update 2026-10-21 (as built).*
- **Definitions table.** Directives are now defined by a table rather than per-directive code. Each entry states `forbidden`, `optional` or `required` for the argument and the value, plus the modifiers it allows; token types are derived from the table.
- **`m-bind` slots.** Both the argument and the value are optional, so `m-bind="attrs"` spreads; at least one of the two must be present.
- **Unknown names.** An unknown `m-…` name parses as a custom directive, which settles the question above for the lexer.
- **Error locations.** Malformed built-ins throw with their source position.

*Update 2026-10-23 — `m-model` (as built).*
- **Hosts.** Allowed only on `<input>` and on components.
- **Argument.** Forbidden on `<input>`; optional on components, which settles C4's argument question.
- **Value.** Must be an identifier or a member expression (`form.email`).
- **Where the checks run.** The value check runs in the lexer, and the host check runs in the stage when the tag closes.
- **Still open.** `<textarea>` and `<select>`, and the modifiers.

*Update 2026-10-24.* `m-bind`'s value is now required, so `:name` alone is an error; its argument stays optional for spreading (`m-bind="attrs"`). `m-else-if` (value required) and `m-else` (no value) join the table.

*Update 2026-10-24 — the table describes all directive behaviour.*
- **Names are normalised to camelCase** (`m-else-if` is `elseIf`), so table keys are camelCase; messages show them as written (`directiveLabel`). **Arguments stay as written:** `:aria-busy` must bind `aria-busy`, and `:viewBox` couldn't be told apart from a normalised `:view-box`. Props can normalise when they're matched (C2).
- **`group`:** a tag may carry only one directive per group. `if`, `elseIf` and `else` are the `selection` group (`m-else at 11 can't share a tag with m-if.`).
- **`attribute`:** the directive binds the plain attribute its argument names (`m-bind`). `merges` maps an attribute to how its written and bound values combine (`class`, `style`).
- **No repeats on a tag** (`assertTagParameters`, run when the tag is complete): not the same directive with the same argument (`m-bind:title at 13 repeats m-bind:title (at 2).`), not the same plain attribute twice, and not a plain attribute with the directive that binds it (`m-bind:title at 12 repeats "title" (at 2).`). Exceptions come from the table: an attribute the directive merges (`class="a" :class="b"`), and `distinct: "modifiers"` on `m-on`, so uses with different modifiers may share a tag (`@keyup.enter` and `@keyup.esc` once key modifiers exist, C8). A dynamic argument (`:[name]`, not read yet) won't count as a repeat: it'll only apply when nothing else on the tag sets that name.
- **Lexer fix:** a camelCase segment (`:viewBox`) was cut at the first capital and failed; a name or argument now has to end where the segment does.

### R10 — Template expressions
*Decided 2026-10-15.*

Directive values (and later interpolations) are read by an expression parser Wesley writes himself, producing a tree, rather than being handed to `new Function` as raw source. Still open: the supported syntax (a JavaScript subset in the no-build-step stage is the working assumption).

*Update 2026-10-23.* The tree is evaluated by walking it against the component's scope: no `new Function`, so it's safe under a strict Content-Security-Policy. Refs among the scope's bindings unwrap automatically, both when read and when assigned, as in Vue.

*Update 2026-10-24 — the syntax, settled for now: a JavaScript subset.*
- **Numbers:** decimal (`1.5`, `.5`, `1e3`, `1_000`), hex, binary, octal and BigInt (`10n`); `1px` is an error. The pattern and `resolveScriptNumber` live in `internal/script.ts`; a number becomes a `literal`.
- **Operators,** in the one precedence table with JavaScript's numbers: arithmetic `-` `*` `/` `%` `**` (`**` groups right to left via `RIGHT_TO_LEFT`), logical `&&` `||` `??` (their own `logical` node, so the right side is only evaluated, and tracked, when needed), and the prefixes `+`, `-` and `typeof` (`+` and `-` are binary or prefix by position; `typeof` arrives as a keyword and is looked up in the same table). As in JavaScript, `-a ** 2` and `??` next to `&&`/`||` without brackets are errors. Evaluation follows JavaScript's conversions (`evaluateUnary`, `arithmetic` in `internal/evaluation.ts`); mixing a BigInt with a number throws.
- **Arrays and access:** array literals (trailing commas fine, holes not supported), computed members (`a[b]`, `ScriptComputedMember`, next to `ScriptNamedMember`), and optional chaining (`a?.b`, `a?.[b]`, `f?.()`; `?.` followed by a digit stays a conditional). A skipped chain passes a private `skipped` marker up through its members and calls, and `exec()` turns it into undefined where the chain's value is used, so `(a?.b).c` still throws and nothing after the `?.` is evaluated or tracked. Assigning to an optional chain is an error. Calls evaluate the callee before the arguments, as in JavaScript.
- **Statements** in body code and function bodies: `return`, `let`/`const` (several declarators; a const needs a value), `if`/`else` (chains, the dangling `else` binding to the inner `if`) and blocks; `{` at the start of a statement is a block, so an object literal there needs brackets. `ScriptBody.statements` is `ScriptStatement[]`. The stage has `block`, `declaration`, `if` and `return` frames; `if` needs one token of lookahead for `else`, which `ScriptParser.refine` gives it through `stage.anticipate(token)`. Bodies and blocks get their own scope (`Environment.declare`; assigning a const or declaring twice throws), and a body gives what it returns.
- **Not yet:** loops, `try`/`catch`, `throw`, destructuring, spread, template literals, `new`, `++`/`--`, hoisting and the temporal dead zone, numeric object keys.
- Verified with 72 + 39 + 44 checks.

### Void elements
*Decided 2026-10-15.*

A tag is void only when it exactly matches a lowercase void name (`input`, `br`, …), from a fixed list rather than a browser check, so the lexer doesn't need a page. `Input` is never void: under C1's case rule it's a component first.
