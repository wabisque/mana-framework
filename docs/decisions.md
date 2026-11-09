# Mana & Ledger — Decision log

_Last updated: 2026-11-02_

When a problem in the [roadmap](roadmap.md) is settled, it's recorded here by ID — the decision, the options weighed, and why — and its row in the roadmap is marked *Decided*, with a one-line summary linking back here. Entries are grouped by area and ordered by ID; a problem settled in steps has one entry per step. How the code is laid out is in [architecture.md](architecture.md).

## Contents

**Core runtime and templates**
- [R1 — Component definition and mounting](#r1--component-definition-and-mounting)
- [R2 — Templates to DOM](#r2--templates-to-dom)
- [R2 addendum — Parse-tree shape](#r2-addendum--parse-tree-shape)
- [Directive rules (lexer)](#directive-rules-lexer)
- [Void elements](#void-elements)
- [R3 (partial) — The reactivity core](#r3-partial--the-reactivity-core)
- [R4 — Attribute bindings](#r4--attribute-bindings)
- [R5 — Event handling](#r5--event-handling)
- [R6 — Conditional rendering](#r6--conditional-rendering)
- [R7 — Lists](#r7--lists)
- [R8 — Native form controls](#r8--native-form-controls)
- [R10 — Template expressions](#r10--template-expressions)
- [R11 — HTML entities in templates](#r11--html-entities-in-templates)
- [R12 — Loading a page's data](#r12--loading-a-pages-data)
- [R13 — SVG](#r13--svg)
- [R14 — Lifecycle hooks](#r14--lifecycle-hooks)
- [R15 — Watching a change](#r15--watching-a-change)
- [R16 — More of JavaScript](#r16--more-of-javascript)

**Components and app structure**
- [C1 (partial) — Lookup order](#c1-partial--lookup-order)
- [C1 (rest) — Registration and resolution](#c1-rest--registration-and-resolution)
- [C2 — Props](#c2--props)
- [C3 — Component events](#c3--component-events)
- [C4 — `m-model` on components](#c4--m-model-on-components)
- [C5 / C6 — Routing, step 1: provide/inject and dynamic components](#c5--c6--routing-step-1-provideinject-and-dynamic-components)
- [C5 — Routing, steps 2 and 3: the router and its guards](#c5--routing-steps-2-and-3-the-router-and-its-guards)
- [C5 — Routing, step 4: Laravel-style routes](#c5--routing-step-4-laravel-style-routes)
- [C6 — Stores, step 1](#c6--stores-step-1)
- [C6 — Stores, step 2: subscriptions](#c6--stores-step-2-subscriptions)
- [C6 — Stores, step 3: persistence and private bindings](#c6--stores-step-3-persistence-and-private-bindings)
- [C6 — Stores, step 4: console tools](#c6--stores-step-4-console-tools)
- [C6 — App events (step 5)](#c6--app-events-step-5)
- [C7 — Teleport](#c7--teleport)
- [C9 — Slots](#c9--slots)
- [C10 — Attribute fallthrough](#c10--attribute-fallthrough)
- [C11 — Nested routes and the current section](#c11--nested-routes-and-the-current-section)
- [C12 — Typed object and array props](#c12--typed-object-and-array-props)
- [C13 — Lazy route components](#c13--lazy-route-components)
- [C14 — Keeping a page alive](#c14--keeping-a-page-alive)
- [C15 — Dialogs](#c15--dialogs)
- [C16 — A searchable picker](#c16--a-searchable-picker)
- [C17 — Template refs](#c17--template-refs)
- [C18 — Leaving a page](#c18--leaving-a-page)
- [C19 — Starting afresh with `:key`](#c19--starting-afresh-with-key)

**Testing**
- [Q1–Q7 — Tests in the repos](#q1q7--tests-in-the-repos)

**Across several problems**
- [Loose ends](#loose-ends)

**Ledger modules**
- [Dashboard — as built](#dashboard--as-built)
- [Accounts — as built](#accounts--as-built)
- [Transactions — as built](#transactions--as-built)
- [Settings — as built](#settings--as-built)
- [Contacts — as built](#contacts--as-built)
- [Reports — as built](#reports--as-built)
- [Invoices and bills — as built](#invoices-and-bills--as-built)
- [Ledger's source folders](#ledgers-source-folders)

---

## Core runtime and templates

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

### Void elements
*Decided 2026-10-15.*

A tag is void only when it exactly matches a lowercase void name (`input`, `br`, …), from a fixed list rather than a browser check, so the lexer doesn't need a page. `Input` is never void: under C1's case rule it's a component first.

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

*Revised 2026-11-03.* **A flush runs effects in the order they were made,** not the order they were queued: each `Effect` has an `id` from a running count (`nextEffectId()` in `internal/tracking.ts`), and the flush takes the queued one with the lowest. An effect made during another's run (a list's rows, an `m-if` branch's bindings) always has a higher id, so the outer one runs first, and a row its list is about to remove is disposed before it could run. Queued in order, a row reading a computed list by index (`lines[index]`) ran against the list's new items when that computed value had heard of the change before the list did — the journal form going from editing a three-line entry to a new two-line one logged evaluation errors. Vue's scheduler sorts its jobs by id for the same reason. `flush-order.mjs` (5 checks) fails without it.

*Closed 2026-11-03.* What R3 asked is answered by what's built: updates are fine-grained, with no virtual DOM. Each binding (a text's interpolation, an attribute, an `m-if` branch, an `m-for` row) is its own effect, so a change re-runs only the effects that read it and touches only their nodes. Handlers run inside `batch()` (R5), so what they write updates the page once; scopes clean up (R9); arrays, Maps and Sets are reactive (R7).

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

### R7 — Lists
*Decided 2026-10-24.*

- **Reactive arrays, Maps and Sets** (`internal/reactive.ts`). Arrays use per-key signals like objects; writing methods (`push`, `splice`, `sort`…) run untracked, in one batch (an effect that pushes doesn't depend on `length`); a write that changes the length notifies `length` and the removed indices; `includes`/`indexOf` also find raw objects. Maps and Sets have every method replaced by a tracking one (`get`/`has` by key, `size` and loops by collection), with values coming out reactive. Raw values are stored, never proxies (`toRaw`).
- **`m-for="item in list"`**, `(item, index)`, `(value, key, index)`, `in` or `of`: `syntax: "iteration"` in the table, read by the stage into a `ScriptIteration`. It loops over arrays, Maps, Sets and other iterables, strings, numbers (1 to n) and plain objects (`iterationEntries`).
- **Rows** (`ListEntity`, named `ForEntity` until 2026-10-27): one effect reads the list and brings the rows in line, matched by `:key` (or index). A row whose key remains with the same named values keeps its DOM and state and is moved; others are built fresh in a scope of their own. `key` is reserved in `m-bind`'s definition (never on an element, a prop or a root). Duplicate keys warn. A row that names the index is rebuilt when its index changes (row names are plain values).
- **With other features:** `m-if` with `m-for` decides the branch first (as in Vue 3); `<template m-for>`; components in a loop; an `m-for` root counts as several roots; a select shows its value again when an `m-for` over its options changes (a MutationObserver).
- Verified with 50 checks.

### R8 — Native form controls
*Decided 2026-10-24.*

`m-model="target"` on `<input>`, `<textarea>` or `<select>`: an effect shows the target's value in the control, and the control's event writes the new value back, untracked and inside `batch()` (`Evaluator.assign`, shared with assignments, so a member target writes through its object). A failure is reported: `Couldn't update m-model="plain": … only a ref from setup() can be assigned`.
- **Described by the table.** `m-model`'s definition has `control: formControl` (`internal/control.ts`), which gives an element's behaviour: text inputs and textareas (`input`, the text), checkboxes (`change`; a boolean, or membership of their own value in an array or `Set`, written as a new one), radios (`change`; checked when the model equals their value) and selects (`change`; the value, or an array with `multiple`). It's worked out again on every update, so a bound `:type` can change the kind, as TextField's password toggle does.
- **Modifiers**, also in the table: `.lazy` (`event: "change"` instead of `input`), `.trim` and `.number` (`transform`, applied in the order written to text and select values). `DirectiveModifier` gained `event` and `transform`.
- **Text** is only written when it differs, so typing doesn't move the caret, and while an input method is composing, updates wait for `compositionend`, as in Vue.
- **Order on an element:** children are now built and placed inside the element in its constructor, and `m-model` applies last, so a select has its options and a bound `:type` is set first. `mount()` only inserts the finished element.
- **Not yet:** `:true-value` / `:false-value`, and non-string values for options, checkboxes and radios (they'd need `:value` to keep the original value); re-syncing a select when its options change (with `m-for`, R7).

### R10 — Template expressions
*Decided 2026-10-15.*

Directive values (and later interpolations) are read by an expression parser Wesley writes himself, producing a tree, rather than being handed to `new Function` as raw source. Still open: the supported syntax (a JavaScript subset in the no-build-step stage is the working assumption).

*Update 2026-10-23.* The tree is evaluated by walking it against the component's scope: no `new Function`, so it's safe under a strict Content-Security-Policy. Refs among the scope's bindings unwrap automatically, both when read and when assigned, as in Vue.

*Update 2026-10-24 — the syntax, settled for now: a JavaScript subset.*
- **Numbers:** decimal (`1.5`, `.5`, `1e3`, `1_000`), hex, binary, octal and BigInt (`10n`); `1px` is an error. The pattern and `resolveScriptNumber` live in `internal/script.ts`; a number becomes a `literal`.
- **Operators,** in the one precedence table with JavaScript's numbers: arithmetic `-` `*` `/` `%` `**` (`**` groups right to left via `RIGHT_TO_LEFT`), logical `&&` `||` `??` (their own `logical` node, so the right side is only evaluated, and tracked, when needed), and the prefixes `+`, `-` and `typeof` (`+` and `-` are binary or prefix by position; `typeof` arrives as a keyword and is looked up in the same table). As in JavaScript, `-a ** 2` and `??` next to `&&`/`||` without brackets are errors. Evaluation follows JavaScript's conversions (`evaluateUnary`, `arithmetic` in `internal/evaluation.ts`); mixing a BigInt with a number throws.
- **Arrays and access:** array literals (trailing commas fine, holes not supported), computed members (`a[b]`, `ScriptComputedMember`, next to `ScriptNamedMember`), and optional chaining (`a?.b`, `a?.[b]`, `f?.()`; `?.` followed by a digit stays a conditional). A skipped chain passes a private `skipped` marker up through its members and calls, and `exec()` turns it into undefined where the chain's value is used, so `(a?.b).c` still throws and nothing after the `?.` is evaluated or tracked. Assigning to an optional chain is an error. Calls evaluate the callee before the arguments, as in JavaScript.
- **Statements** in body code and function bodies: `return`, `let`/`const` (several declarators; a const needs a value), `if`/`else` (chains, the dangling `else` binding to the inner `if`) and blocks; `{` at the start of a statement is a block, so an object literal there needs brackets. `ScriptBody.statements` is `ScriptStatement[]`. The stage has `block`, `declaration`, `if` and `return` frames; `if` needs one token of lookahead for `else`, which `ScriptParser.refine` gives it through `stage.anticipate(token)`. Bodies and blocks get their own scope (`Environment.declare`; assigning a const or declaring twice throws), and a body gives what it returns.
- **Not yet:** loops, `try`/`catch`, `throw`, destructuring, spread, template literals, `new`, `++`/`--`, hoisting and the temporal dead zone, numeric object keys. (All but the last two are coming in with R16, decided 2026-11-03.)
- Verified with 72 + 39 + 44 checks.

### R11 — HTML entities in templates
*Decided and built 2026-11-03.*

Found 2026-10-26: `:style="'url(&quot;…&quot;)'"` kept its `&quot;`. Worse, a template read from the page's own HTML (`mount()`'s fallback) comes back from `innerHTML` with `&` written as `&amp;` and `<` as `&lt;`, so `:disabled="busy && !ok"` or `{{ a < b }}` there didn't work at all.
- **Decoded as Vue decodes them,** wherever the browser would: static text and `{{ }}` as text; attribute values, plain props and directive values as an attribute's value, before the expression is parsed. *Rejected:* numeric references and a short table only (anything else stays literal); not decoding (write the character itself).
- **By the browser's own parser,** so every named reference works with no table to ship: text through a `<textarea>` (RCDATA: references decoded, no elements), an attribute's value through an attribute of an inert `<template>`. Each keeps its own rules, so the legacy `&copy` in `href="/find?a=1&copy=2"` stays as written. Without a document, or with no `&`, text is left as it is.
- **Parsing:** a value whose decoding changes nothing is parsed where it is, as before. Otherwise the decoded copy is parsed, with no terminator, since it may hold one (`:title="&quot;Save&quot;"`), and the extract ends at the original's; positions inside it count in the decoded copy. As in Vue, an interpolation with references ends at the first `}}`. A text token keeps its `source` as written; its `content` is decoded.
- **Whitespace:** a decoded `&nbsp;` isn't whitespace: it ends an `m-if` chain, and counts as a root. `isHTMLWhitespace()` (space, tab, line feed, form feed, carriage return) replaces `trim()` in those checks.
- **Built:** `decodeHTMLText()`, `decodeHTMLAttribute()`, `extractDecodedScript()` and `isHTMLWhitespace()` in `internal/html.ts`, used by `TemplateLexer`.
- Verified with 15 checks (`entities.mjs`, an in-DOM template among them), in real Chromium, and every earlier suite.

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

### R14 — Lifecycle hooks
*Decided 2026-10-31.*

- `onMounted(callback)` and `onUnmounted(callback)`, called in `setup()` (elsewhere they warn and do nothing). `collectHooks()` (`internal/lifecycle.ts`) gathers a setup's hooks onto its component.
- **Mounted** runs once the component's DOM is in the page: `Entity.settle()` runs pending mounted hooks innermost first, called after `app.mount()`, and when `m-if`, `m-for` or `<Component :is>` builds something new. **Unmounted** runs when the component goes.
- A store's setup collects no hooks (`collectHooks(null, …)`), so a store built in a component's setup doesn't tie itself to that component.
- Verified with 9 checks (`lifecycle.mjs`).

### R15 — Watching a change
*Decided and built 2026-11-02.*

Surfaced by Ledger code reacting to one change by hand: `effect()` reading the source, then `untrack()` around the reaction (toasts, `AccountDialog`, `VerifyEmail`), or a value read only to subscribe (`void route.path` in `AppLayout`). `effect()` was already Vue's `watchEffect` in all but name: it belongs to the scope it's created in and stops with it. What was missing was Vue's `watch`; the pre-restart core had one.

- **Names:** `watch()` beside `effect()`, which keeps its name. *Rejected:* renaming `effect` to `watchEffect` (Vue's name), or offering both.
- **Sources:** a getter, a ref (or any signal), a computed value, or a list of them: `watch([period, () => props.id], ([period, id], [lastPeriod, lastId]) => …)`. Not a reactive object on its own: `watch(() => form, …, { deep: true })` says what's meant.
- **The callback** gets the new value, the old one, and `onCleanup()`. Only the source is tracked; the callback runs untracked, inside the watch's scope. It's called only when the value changes (`Object.is`, item by item for a list), so writes that end where they started don't call it.
- **Options:** `immediate` (called once at the start too, with no old value), `deep` (reads everything inside the value with `traverse()`, and calls on any change inside it, even when it's the same object) and `once` (stops after the first call).
- **Stopping:** it returns a function that stops it; it also stops with its scope (a component going, an `m-if` branch switching). Either way the last cleanup runs, so an answer that arrives for an old value, or after the page has gone, can be ignored (`VerifyEmail` does this).
- **Built** on `Effect` (`watch()` in `internal/reactivity.ts`, types in `reactivity/index.ts`): the effect reads the source, then runs the rest untracked; a small disposable in the scope runs the cleanup when the scope goes. The overloads type the callback for each kind of source; the implementation takes it as any function and calls it with `Reflect.apply`, since an implementation has to accept every overload's callback.
- A store's `$subscribe()` is now a deep watch of its state.
- **`onWatcherCleanup(cleanup, failSilently?)`** (2026-11-03) registers a cleanup from inside a watch callback without naming the parameters before `onCleanup`; it works while the callback runs, before anything it awaits, and warns anywhere else unless `failSilently`. A watch set off inside another's callback keeps its own. `VerifyEmail` and the Transactions search use it. `effect()` has no cleanup of its own yet.
- Not yet: a `flush` option (a watch runs with the other effects, before the batch that triggered it returns), left out since effects are synchronous (R3).
- Verified with 26 checks (`watch.mjs`); Ledger's suites cover the five places now using it.

---

### R16 — More of JavaScript
*Decided 2026-11-03; built in three steps, the same day.*

R10 settled a JavaScript subset and listed what it left out. All of it comes in, so a handler or a body reads like the JavaScript it is:
- **Step 2:** template literals (with `${}` and nesting), `++`/`--` (prefix and postfix, onto a name or member, as assignment is), `new` (with or without arguments), and spread in calls, array literals and object literals.
- **Step 3:** destructuring — object and array patterns, defaults, rest — in `let`/`const`, function and arrow parameters, and `m-for` aliases (`m-for="({ id, name }, i) in rows"`).
- **Step 4:** loops (`for`, `for…of`, `for…in`, `while`, `do…while`, with `break` and `continue`), `try`/`catch`/`finally`, and `throw`.
- *Rejected:* declaring the subset final (logic in setup() only).

*Step 2, built 2026-11-03.*
- **Template literals:** the lexer reads one whole, as it reads a string: `scriptLiteralEnd()` finds its closing backtick, skipping each `${…}` to the `}` that closes it (`closingBrace()`, which skips strings, nested literals and braces), and each expression is parsed as a value of its own. So `${ { a: 1 }.a }`, `${ '}' }` and nested literals work, and an interpolation can hold `}}` inside one. The node, `template`, has the cooked text pieces (`quasis`) and the `expressions`; values become text as JavaScript makes them (a Symbol throws). Tagged templates aren't supported. `opensArrowParameters()` skips template literals too.
- **`++` and `--`:** an `update` kind in the operator table. Before a value it waits like a prefix (`++a ** 2` is fine); after a finished value it applies at once, since only members and calls bind tighter, so `-a++` is `-(a++)` and `a+++b` is `(a++) + b`. The target is a name or member, never an optional chain (as for `=`). Evaluating reads and writes it once, through the same object and key (`Evaluator.assign()` hands its callback a reader), so `o[k()]++` calls `k` once; a BigInt stays one, anything else becomes a number (`toNumeric()`).
- **`new`:** a frame of its own reads the callee, members included; the first `(` turns it into a call frame marked `construct`, whose `)` places a `new` node. Anything else ends it without arguments — an operator or `?` (`closeNew()`), or whatever settles frames — so `new Date - 0` is `(new Date) - 0` and `new a.B(c).d` is a member of the new object. `new new F()()` works; `new a?.B()` and `new -A` are refused, as in JavaScript. Evaluating it takes the callee, then the arguments, and calls `Reflect.construct()`; anything but a function "isn't a constructor".
- **Spread:** a `...` token. Where an array's element, a call's (or `new`'s) argument or an object's property starts, the frame keeps where the `...` began, and the finished item is wrapped as a `spread` (not a ScriptNode: it can't stand alone). Arrays and arguments take whatever iterating gives (`spreadItems()`; anything not iterable throws, naming the code); objects copy own enumerable keys, symbols included, with `null` and `undefined` copying nothing (`spreadProperties()`). Rest parameters come with destructuring (step 3).
- Verified with 66 checks (`syntax-step2.mjs`) and every earlier suite. Noticed, outside R16: compound assignment (`+=`) isn't supported, and `new Date + 1` gives a number where JavaScript gives text, since `+` tries `valueOf()` first for every object.

*Step 3, built 2026-11-03.*
- **Patterns:** a `ScriptPattern` is a name, an `arrayPattern` (items, holes as null, a rest) or an `objectPattern` (properties by key, shorthand or `key: target`, a rest that's a name); any slot can take a default (`patternDefault`). They're read where they can only be patterns — a declaration's target, a parameter list, m-for's aliases — so no cover grammar is needed: a `pattern` frame reads an array or object pattern, and the same frame reads a function's parameters (`shape: "parameters"`) and m-for's bracketed aliases (`"aliases"`) as lists. A default after `=` is read like any expression in that frame. Errors as JavaScript's: a pattern declarator needs a value, a rest must be last and has no default, an object pattern's rest is a name, holes only in array patterns.
- **Declarators** now have a `target` (a name or a pattern) instead of `name`; functions have `parameters` (patterns with defaults) and a `rest`.
- **Evaluating:** `Evaluator.destructure()` hands each bound name and its value to a callback — `environment.declare()` for `let`/`const`, the call's locals for parameters. A default is evaluated only for undefined, with the names before it in scope; an array pattern takes what iterating gives; an object pattern reads properties, its rest a copy of the own enumerable ones it didn't name; null and undefined can't be destructured. `patternNames()` (`internal/script.ts`) lists what a pattern binds, so m-for refuses the same name twice across patterns.
- **m-for:** `({ id, name }, i) in rows`, `{ name } in rows` and `[key, value] of Object.entries(…)` work; aliases have no defaults or rest at the top level, and still number one to three. A kept row would keep what it destructured when it was built, so with a pattern among the aliases the row's names are read through a computed value its scope owns (`Environment.derive()`, `DerivedLocals`): `{ name }` follows `row.name` as `row.name` would. Rows with plain names work as before; a destructured alias can't be assigned. A row whose value can't be destructured is reported, and the others render.
- Verified with 46 checks (`syntax-step3.mjs`) and every earlier suite.

*Step 4, built 2026-11-03.*
- **Loops:** a `loop` frame reads each kind by phase — a `for`'s head (`init`, `test`, `update`, any of them empty; `init` a declaration or an expression), a `while`'s or `do`'s condition, what `for…in`/`for…of` loops over, and one statement as the body, held while it's an expression, as an `if` branch is. A declaration at the start of a `for` that meets `of` or `in` becomes the loop's binding (a name or a pattern, with `let` or `const`; an existing name isn't supported). `do` waits for its `while` in a new "keyword" mode. A declaration can't be a loop's whole body.
- **Running them:** a statement now ends with a `Completion` — `return` (with its value), `break`, `continue`, or normally — which loops take and everything else passes on. Each turn of a `for` runs in a copy of its names (`Environment.fork()`), so functions made in it keep that turn's `let`; each turn of `for…in`/`for…of` declares its own. `for…of` reads lazily (`iterableOf()`), so breaking out of an endless generator stops it; `for…in` takes enumerable keys, none for null (`enumerableKeys()`).
- **`break` and `continue`** are frames like `return`'s (`keyword` on the return frame), refused outside a loop of the same function; no labels.
- **`try`:** a frame reads its block, then a `catch` (its name optional, one name or pattern, read as a list of one) or a `finally`, one of which must come; after a catch, a `finally` may (both waited for as `if` waits for `else`). Running it: the block, then the catch with the error, then the finally always; a finally that returns, breaks or continues overrides, as in JavaScript. **`throw`** needs a value and throws it as it is.
- Verified with 51 checks (`syntax-step4.mjs`), every earlier suite, and Ledger in real Chromium (its pages, the journal form and the account picker, no console errors).

## Components and app structure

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

### C1 (rest) — Registration and resolution
*Decided 2026-10-23.*

- **Where components are registered.** Both places, as in Vue. A definition lists the components its template uses (`components: { TextField }`), and the app can register components for every template (`app.component("TextField", TextField)`). Local registrations are checked first, then app-wide ones.
- **How `text-field` finds `TextField`.** Registrations are stored under their normalised name (`normaliseTag`), which is the same key a tag's `name` already carries. So `<TextField>` and `<text-field>` both find it.
- **Unregistered component tags.** The tag is built as an element. A PascalCase tag with a native counterpart (`<Button>` → `<button>`) does this silently; anything else warns first. This keeps web components and custom elements working, so they need no rule of their own.
- **Where resolution happens.** In the renderer, not the parser: the parsed tree is cached and shared, but the registry belongs to whoever uses the template. Each component instance builds its template in a `RenderScope` of its own. An element's children use the scope of the template they're written in.
- **Parameters and children on a component tag.** Kept on the instance, unused, until props (C2), slots (C9) and attribute fallthrough (C10).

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

### C3 — Component events
*Decided 2026-10-24.*

As in Vue: a component declares `emits: ["close", "itemPicked"]`, and `setup(props, { emit })` (or `$emit` in its template) calls the listeners on its tag (`@close="open = false"`, `@item-picked="choose"`).
- **Names** match across kebab-case and camelCase on both sides (`@item-picked` hears `emit("itemPicked")` and `emit("item-picked")`).
- **Handlers** follow `m-on`'s rules (now `Evaluator.handle(node, args, environment, context)`, shared with DOM listeners): a named handler gets everything emitted, a statement gets the first value as `$event`; each runs in the parent's scope, untracked, in one `batch()`, with failures reported. `.once` applies; the other modifiers are about DOM events and warn.
- **With fallthrough (C10):** a listener for a declared event stays with the component; an undeclared one passes on to the root as a DOM listener; a listener on an outer tag reaches an inner root component that declares the event. Emitting an undeclared event still reaches matching listeners, with a warning; after unmount, emit() reaches nobody.
- **Typing:** `defineComponent()` has a second const type parameter for `emits`, so `emit()` only takes declared names (`SetupContext<TEvent>`), and a component that declares none can't emit.
- **Not yet:** names with a colon (`@update:title`), the object form of `emits` with validators, `attrs` in the setup context.
- Verified with 12 checks and a type test.

### C4 — `m-model` on components
*Decided 2026-10-24.*

A linked prop, like Vue 3.4's `defineModel`, without events (C3). `m-model="name"` fills the `modelValue` prop (`m-model:title` fills `title`): reading it reads `name` like `:prop` would, and writing it, from the child's template (`<input m-model="modelValue">`) or `setup()` (`props.modelValue = …`), writes `name` in the parent. It's the only prop with a setter; `Environment.assign` tries the setter, so other props still give `props are read-only`. A component that doesn't declare the prop gets a warning: `m-model="name" needs the component to declare a "modelValue" prop`.
- Weighed: Vue's `modelValue` prop plus an `update:modelValue` event (needs C3, and a computed with a setter in every component).
- **Typing:** `PropsOf` still makes every prop read-only, so writing the model prop in `setup()` is a type error; a `model: true` option on the prop could make it writable when needed.
- Verified with 45 checks (every control, the modifiers, composition, components, and the sign-in page end to end).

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

### C5 — Routing, step 4: Laravel-style routes
*Decided 2026-11-01.* Wesley chose Laravel's route format over Vue's; route objects with `children` stay.

- **Params:** `{id}`, and `{id?}` for one that may be left out (`/reports/{year?}` matches `/reports` and `/reports/2026`; a missing param is absent from `params`, not `""`). A param is a whole segment. `:id` throws, pointing at `{id}`; a param named twice throws. `*` stays for "not found".
- **`where`:** `{ id: "\\d+" }`, regular expressions as strings, as in Laravel's `->where()`; applies to the children's params too (theirs winning). `".*"` lets a last param take slashes. Each param is captured by a named group, so a constraint's own groups don't shift the others. A constraint that isn't a regex throws; one naming a param no route has warns.
- **Names:** `name` on a route; `router.url(name, params)` builds the path as Laravel's `route()` does — a missing required param, or one that breaks its constraint, throws; a missing optional one drops its segment; params the path doesn't have go in the query string. `push({ name, params, query, hash })`, `<RouterLink :to="{ name, params }">` (checked by `routeTarget()`, no casts), `route.name`. Two routes with one name warn.
- **Middleware:** `router.middleware(name, handler)` (returns a remover); routes list `middleware: "auth"` or `["auth", "role:admin,owner"]` — parameters after `:` reach the handler. It runs after the `beforeEach()` guards, outermost first, each entry once, and answers as a guard does. Middleware that isn't registered cancels the navigation with an error, rather than skipping its check.
- **Ledger:** routes are named with Laravel's own auth names (`login`, `register`, `password.request`, `password.reset`, `verification.verify`), the signed-in page is `dashboard`, and `auth`/`guest` middleware replace the `signedIn`/`signedOut` meta and the guard. Redirects in code go by name; template links still use paths.
- Verified with 33 checks (`laravel.mjs`), the updated router, nested and Ledger suites, and every earlier suite.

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
- **Ledger:** `src/shared/events.ts` (`SIGNED_OUT`); the session store emits it from `signOut()`; `main.ts` installs `createEvents()` and sends the user to `/login` on it, so Home's button just calls `signOut()`.
- Verified with 9 checks (`bus.mjs`), a type test, and the Ledger end-to-end test.

### C7 — Teleport
*Decided 2026-10-29.*

- `<Teleport to="body">` (also `:to`, `disabled`/`:disabled`) is an artefact (`TeleportEntity`): its children render at the end of the target (a selector or an element) while staying part of the component that wrote them — bindings, scope, provide/inject, listeners — and go with it. An empty comment marks its place; `disabled` renders in place; changing `to` or `disabled` moves the children; a missing target renders in place with a warning (the target must exist when the Teleport mounts, as in Vue).
- **Ledger (A4):** a toast store (`error`, `dismiss`, `clear`; cleared on navigation) and `ToastHost` in App, teleported to `<body>`. Non-field rejections are toasts; field ones stay on the field.
- Verified with 11 checks (`teleport.mjs`) and the Ledger end-to-end tests.

### C9 — Slots
*Decided 2026-10-24.*

As in Vue. `<slot>` and `<template>` are artefacts (exact lowercase names, `ARTEFACT_TAGS`): `<slot name="…">` is where a component's template shows the content its tag gave it ("default" when unnamed), with its own children as the fallback; `<template>` is a group with no element of its own (so `<template m-if>` and `<template m-for>` work).
- **Giving content:** `<template #name>` (`m-slot:name`, `#` is an alias in the table) directly inside a component's tag fills that slot; everything else (whitespace and comments aside) fills the default one. Content is built where its `<slot>` stands, in the scope it was written in, and stays live.
- **Scoped slots:** a slot's other attributes are its props (`<slot :value="row">`, then `<template #item="slot">{{ slot.value }}</template>`), a reactive object kept in step; `m-slot="box"` on the component's own tag names the default slot's props. `$slots` and `slots` in setup say which slots have content. `RenderScope.slots` carries a component's slot content.
- **Errors:** `<template #a>` not directly inside a component's tag, `#a` on an element, `#a="p"` on a component's own tag, props that aren't a name. Warnings: a slot given content twice, loose content beside `<template #default>`.
- **Not yet:** destructured slot props; a bare `<template m-slot>` (use `#default`).
- Verified with 22 checks; TextField's `action` slot holds "Forgot password?".

### C10 — Attribute fallthrough
*Decided 2026-10-24.*

Vue 3's rules. Everything on a component's tag that isn't a declared prop passes on to its root: plain attributes, `:name` bindings and `@event` listeners (events the component emits will be held back with C3). `m-model` always belongs to the component; custom directives aren't passed on yet.
- **Where:** the single root (whitespace and comments aside); with an `m-if` root, whichever branch is shown; a component root passes them on again, so a chain of roots works, and what an outer tag passes on can fill an inner root's props (the outer tag wins). With several roots nothing is passed on, with a warning (`<Two> has no single root, so id, @click on its tag can't be passed on (C10).`), unless the component sets `inheritAttrs: false`, which turns fallthrough off.
- **Scope:** what passes on keeps the scope it was written in (`InheritedParameters { parameters, scope }`), so a binding on the tag is evaluated in the parent and stays live. `Renderer.root()` builds a component's template and hands the groups to its root; every entity builder takes an `inherited` argument.
- **Merging,** in `ElementEntity`: each attribute's sources are gathered by name, the element's own tag first, then each component it's the root of. For most attributes the last source wins, so a component's tag overrides its template; where `m-bind`'s definition merges an attribute (`class`, `style`), every source counts, in order, in one effect. Listeners from every source run.
- **`$attrs`** (and `attrs` in setup's context) arrived with the loose ends, below.
- Verified with 17 checks.

### C11 — Nested routes and the current section
*Decided 2026-10-31.*

- A route can have `children`: their paths continue the parent's (`""` is the parent's own path; one starting with `/` stands alone), and children are tried before their parent. `compileRoutes()` flattens the tree; each compiled route keeps its `chain`, outermost first.
- `<RouterView>` shows the chain by depth: each one injects its depth and provides the next, so a layout's nested `<RouterView>` shows the child, and the layout (and its state) stays while the child changes.
- `route.chain`, and `route.meta` merged down the chain, the innermost winning.
- `router-link-active` by path prefix (`isActivePath`): `/accounts` is active on `/accounts/42`; `/` only on itself. `router-link-exact-active` and `aria-current` stay exact.
- **Ledger:** the signed-in pages are children of `AppLayout`, which renders a nested `<RouterView>` instead of each page wrapping itself.
- Verified with 10 checks (`nested.mjs`).

### C12 — Typed object and array props
*Decided and built 2026-11-02.*

Surfaced by the dashboard: its chart takes a list of series, but `type: Array` types a prop `unknown[]`, and Vue's answer, `type: Array as PropType<Series[]>`, is a cast. Until now the chart was drawn in the page's own template.
- **A type guard says the type.** A prop definition takes `validator?: (value: unknown) => boolean`; when it's a guard (`(value: unknown): value is Series[]`), `PropValue` infers the prop's type from it. `items?: (value: unknown) => boolean` checks each item of an array, and a guard for one item (`value is Series`) types the prop `readonly Series[]` — read-only, since props are. `type` still says the runtime class; a validator, then items, take precedence for the type. The check and the type come from one function, so they can't drift apart. *Rejected:* a `PropType<T>` marker (a cast, or a phantom field nothing checks); a generic on `defineComponent()` (the props written twice).
- **A failed check warns and keeps the value**, as a wrong type does (C2): `The prop "series" isn't what its validator expects: got …`, `Item 2 of the prop "series" isn't what its items check expects: got …`, or `expects an array` for `items` on something else. The type is checked first, then the validator, then the items; null and undefined still fail only a required prop. *Rejected:* dropping the value for its default.
- **In Ledger:** `src/shared/chart.ts` has `isBarSeries()` and `isText()`; `components/BarChart.ts` takes `categories` (`items: isText`), `series` (`items: isBarSeries`), `currency` and `label`, and draws the SVG and its legend, narrower on phones. The dashboard passes them in.
- Verified with 9 checks (`typed-props.mjs`) and type tests, plus every earlier suite.

### C13 — Lazy route components
*Decided and built 2026-11-01.*

- **Where:** routes first. A route record's `component` can be a loader, `() => import("@/views/Accounts")`, giving a module whose default export is the component, or the component itself (`RouteComponentLoader`). A general `defineAsyncComponent()` waits until a component outside the routes needs one.
- Weighed: `defineAsyncComponent({ loader, loading, error, delay, timeout })` for any component, with routes using it like any other (RouterView would show its loading state); both at once.
- **When:** while navigating, after the guards and middleware, so a navigation they cancel or redirect downloads nothing; a lazy layout and its lazy child load together. The current page and URL stay until the new page is there (as Vue Router does); `push()` resolves then, and `isReady()` waits for the first page.
- Weighed: switching at once and showing a placeholder in `<RouterView>` until the page arrives.
- **Once:** a loaded component is kept per route; navigations needing it meanwhile share the request; one overtaken by a newer navigation still keeps what it loaded.
- **Failures:** a failed load cancels the navigation (a cancelled back or forward puts the URL back) and goes to `router.onError((error, to) => …)`, or is logged without a handler; the next visit tries again.
- **`route.components`:** the chain's components by the same index; `<RouterView>` shows `route.components[depth]`. Only a location from `resolve()` can hold `null` there, for a page not loaded yet.
- **Ledger:** every page in `routes.ts` is lazy but Sign in, which comes with the app (Wesley), as `AppLayout`, which frames every signed-in page, does.
- Verified with 16 checks (`lazy.mjs`) and every earlier suite.

### C14 — Keeping a page alive
*Decided and built 2026-11-01; revised the same day.*

Surfaced by the dashboard, which lost its period and figures when you left and came back.
- **First version:** a `<KeepAlive include exclude max>` artefact around `<RouterView>`, reaching the `<Component :is>` inside it through provide/inject. *Revised (Wesley):* its props then described pages it never saw directly, through how `<RouterView>` happens to be built; keeping pages belongs to `<RouterView>`, controlled by its own props.
- **`<RouterView keep-alive>`:** `keep-alive="dashboard, accounts.*, /settings*"` picks pages as Laravel's `routeIs()` and `is()` do — an entry starting with `/` matches the path, any other the route name, `*` a wildcard (so `/settings/*` doesn't match `/settings`) — so unnamed routes can be kept too; a bare `keep-alive` keeps every page, `false` none. `:max` caps how many, the page showing included. It's bound: pages a new value doesn't pick are dropped. Each `<RouterView>` decides for itself. Internally it's `<KeepAlive>` around its `<Component :is>`, with a test that checks which route each page was last shown for.
- Weighed: picking by route name only (unnamed routes can't be named); by component name; a `keepAlive: true` flag on the route; a function on the prop; a meta key.
- **`router.is(...patterns)`:** the same matcher (`routeIs()` in `internal/router.ts`) for the current route, reactive.
- **`<KeepAlive>`:** only a single `<Component :is>` written directly inside it (anything else warns and keeps nothing); `include` and `exclude` take component names (a list or an array) or a test given the component; `max` drops the least recently shown, the one showing counted. What its component passes on (C10) goes to the `<Component :is>`, and it counts as a single root. As in Vue, which takes one child, since only something that replaces something else in the same place needs keeping.
- Weighed: Vue's slot form (needs destructured slot props); every direct child that switches (several `<Component :is>`, `m-if` chains between components), each with its own cache — left for later.
- **How:** `KeepAliveCache` holds the components put away, by definition, least recently shown first. Leaving a kept component moves its entities into a document fragment and keeps its scope; showing it again takes it from the cache (before the one leaving is put away, so that can't drop it) and mounts it back.
- **While hidden:** a kept page keeps running (its effects and resources follow changes); a kept layout keeps following the route, so its child page is rebuilt on return. `onActivated()` runs when a kept page first mounts and each time it comes back, `onDeactivated()` when it's put away or unmounted while showing — for the page and every component in it, inner ones first (`Entity.activate()`/`deactivate()`); a component built later inside a showing kept page hears `onActivated()` right after `onMounted()` (it injects the `KeepAliveKeptTree`).
- Weighed: pausing a hidden page's effects and catching up on return (newer ground, more to build).
- **Not yet:** a `<Teleport>` inside a kept page leaves its content at the target while the page is put away.
- **Ledger:** `AppLayout` has `<RouterView keep-alive="dashboard" />`; the dashboard (now named `Dashboard`) reloads its figures in the background on return, dimmed until they arrive.
- Verified with 29 checks (`keepalive.mjs`), 3 more in `ledger-dashboard.mjs`, and every earlier suite.

### C15 — Dialogs
*Decided and built 2026-11-02.*

Surfaced by Accounts, whose accounts were added and changed in a dialog over the list (G4). Those became pages on 2026-11-02; the archive or delete confirmation (G5) still uses a dialog.
- **Built on the native `<dialog>`:** `showModal()` puts it in the top layer (no `<Teleport>` or z-index), makes the page behind it inert, moves focus in, closes on Escape, and gives focus back when it closes, in every current browser. Mana only connects it to state.
- Weighed: Mana's own (a `<Teleport>` to `<body>`, a focus trap, an inert page, Escape handling, focus return) — rebuilding what browsers do, easy to get subtly wrong.
- **`m-model` on `<dialog>`:** `<dialog m-model="editing">` — true opens it with `showModal()`, false closes it, and when the browser closes it (Escape, a `<form method="dialog">`) the model becomes false. A dialog control beside the input, checkbox, radio and select ones (`internal/control.ts`), listening for `close`; `<dialog>` joins m-model's hosts. A dialog whose model starts true opens once it's in the page (`showModal()` refuses one that isn't), by the next microtask.
- Weighed: a directive of its own (`m-modal`); a `<Modal>` artefact (it couldn't be `<Dialog>`: artefacts resolve before native elements, so it would capture every `<dialog>`).
- **Dismissal, per dialog:** the standard `closedby` attribute, written or bound — `any` (Escape or a click on the backdrop), `closerequest` (Escape, a modal's default), `none` (neither: it must be answered). Browsers that support it (Chromium 134, Firefox 141) handle it; elsewhere (Safari, so far) m-model fills it in: `none` prevents the cancel event, `any` closes on a click outside the dialog's box. Read on each event, so a bound `:closedby` can change.
- Weighed: m-model modifiers (`.backdrop`, `.persistent`) — Mana's own names for what HTML now has an attribute for; Escape only, or Escape and backdrop, for every dialog.
- Verified with 15 checks in jsdom (`dialog.mjs`, against a stand-in for the browser's dialog, the fill-in included) and 12 in real Chromium (modal, inert page, Tab kept inside, Escape, focus returned, each `closedby` value, `<form method="dialog">`), and every earlier suite.

### C16 — A searchable picker
*Decided 2026-11-02; built with the Transactions list.*

Surfaced by Transactions: a journal line's account is picked by typing a name or code (T2), as is the list's account filter (T6).
- **Ledger's own `AccountPicker`**, built with what Mana has (`m-model`, props, events, `<Teleport>`, `watch`, template refs). Mana gains a general piece only if building it shows one missing. *Rejected:* a `<Combobox>` artefact in Mana's core — Vue ships none either, and it would fix one app's markup in the framework.
- **The ARIA combobox pattern** (with a listbox popup): focus stays in the text field (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`); the list is a `listbox` with a group per account type; arrow keys move the active option, Enter picks it, Escape closes and restores. *Rejected:* `<input list>` with a `<datalist>` — no groups, no code beside the name, and different in each browser.
- **Its list is teleported to `<body>`** (C7) and placed over the field from its measured box, so no container can clip it; it follows scrolling and resizing while open. Measuring the field needed template refs: C17. *Rejected:* positioned under the field inside the line.
- **Text that matches nothing reverts** when the field is left: typing only filters, and leaving without picking puts back the account chosen (or nothing). While nothing matches, the list says so. *Rejected:* keeping the text with an error on the line.
- **Built:** `components/AccountPicker.ts`, `<AccountPicker id m-model clearable placeholder invalid describedby>`, filling an account's id. Names match anywhere, codes from their start, with the match marked; the active option scrolls into view. The list is `position: fixed`, measured from the field (`useTemplateRef("field", HTMLInputElement)`) on opening and on every scroll (captured, so inner scrolling counts) and resize; it opens above when there's more room there, and stays inside the window's edges. Options take `mousedown.prevent`, so clicking one doesn't blur the field first. `accountLabel()` ("1010 · GCB current account") is in `src/shared/accounts.ts`.
- Verified in jsdom (`ledger-transactions`) and in real Chromium (11 checks: placed under the field and on top, keyboard, revert on Tab, a click picks, following a scroll, opening above, a phone's width).

### C17 — Template refs
*Decided and built 2026-11-02.*

Surfaced by C16: placing the picker's list means measuring its field, and component code had no way to reach an element in its own template.
- **Both of Vue's ways.** `ref="name"` on a tag fills a ref setup() returns under that name; `useTemplateRef("name")` gives a read-only computed one setup() needn't return. Both can be filled at once. `useTemplateRef("name", HTMLInputElement)` takes the type and checks it (null otherwise), so it's typed without a cast; without one it's `unknown`. *Rejected:* no refs at all, reaching elements through `$event`.
- **When:** filled as the element is built, so it's there by `onMounted()`; back to null once it goes (an `m-if` branch switching). Inside an `m-for` row the ref holds a list, an item joining or leaving with its row (a new array each time, so watchers hear it).
- **On a component's tag:** its public instance (`publicInstance()` in `internal/component.ts`) — everything setup() returned, or only what it passed to `expose()` (a new member of the setup context), by name, refs unwrapped as in the template; setting a ref's name sets the ref, anything else warns.
- **Whose ref it is:** the component whose template the tag is written in — slot content's refs fill the component that wrote it. `ref` joins `key` as a reserved attribute: never on the element, never a prop or passed on.
- **Built:** `TemplateRefs` (renderer), one per component, carried in the render scope (`refs`, with `loop` marking m-for rows); `ElementEntity` and `ComponentEntity` attach on build and detach on release; `useTemplateRef()` and `collectTemplateRefs()` in `internal/template-ref.ts`, the latter wrapping setup() like `collectHooks()`.
- **Warns:** a `ref="x"` that fills nothing (once per name), a bound `:ref` (not supported; only `ref="name"`), and `useTemplateRef()` outside setup().
- Verified with 28 checks (`refs.mjs`) and every earlier suite.

### C18 — Leaving a page
*Decided and built 2026-11-03.*

Surfaced by Settings (S4): leaving a form with unsaved changes should ask first, and the journal and account forms want the same. Mana's router had app-wide `beforeEach()` guards and named middleware, but nothing for the page that's showing.
- **Vue Router's pair, `onBeforeRouteLeave(guard)` and `onBeforeRouteUpdate(guard)`,** called in setup() by a page or any component inside it. A leave guard runs when a navigation would take its page away; an update guard when the page stays but its route changes (new params, `/accounts/1/edit` → `/accounts/2/edit`, or a nested route). The guard gets `to` and `from` and gives false to stay, true or nothing to go, a route to go there instead, or a promise of any of them, so Ledger can ask in a dialog. *Rejected:* only the leave guard; a `beforeLeave` on the route record (it can't see the page's state).
- **Which page:** each `<RouterView>` provides its depth (`ROUTER_VIEW_DEPTH`, now in `internal/router.ts`), so a guard knows which route of the chain is its page's; the router keeps it with that route (`router.pageGuard()`) and removes it when the page's scope goes. A kept-alive page that isn't showing isn't asked.
- **Order, as Vue Router's:** the leave guards of the pages going (innermost first; a page's own in the order they were added), the `beforeEach()` guards, the update guards of the pages staying, then the route's middleware. A refusal on the back button puts the URL back, as for any guard.
- **Reloading or closing the tab** is the browser's `beforeunload`, which no router sees: Ledger's own composable adds it alongside the leave guard while a form has changes. *Rejected:* a helper in Mana.
- Called outside a page, they warn. Verified with 12 checks (`leave-key.mjs`).

### C19 — Starting afresh with `:key`
*Decided and built 2026-11-03.*

Surfaced by Settings (S12): switching organization mustn't leave anything of the last one showing — kept-alive pages (C14), a page's filters and forms.
- **`:key` on any element or component, as in Vue.** Outside m-for (whose rows it keys, as before), a tag with a bound `:key` is wrapped in a `KeyedEntity`: an effect reads the key and, when it really changes (`Object.is`), the tag is built afresh in a scope of its own — unmounted and mounted again, its state and everything inside it new. Other changes still update it in place, and an anchor keeps its place among its siblings. A plain `key="…"` never changes, so it's left alone. `<RouterView keep-alive :key="organization.id">` drops the pages it kept. *Rejected:* reloading the page; an `app.restart()`.
- **Stores** need nothing new: what belongs to an organization loads through `resource()` reading the organization's id, so it reloads by itself when that changes (R12); anything else is cleared with `$reset()`. *Rejected:* resetting every store at once.
- Verified with 8 checks (`leave-key.mjs`), and every earlier suite.

---

## Testing

### Q1–Q7 — Tests in the repos
*Decided 2026-11-07.*

Until now the 69 suites (45 for Mana, 24 for Ledger) lived in a scratch folder outside both repos, each a plain script with its own `check()` helper and a jsdom setup line, run by two shell scripts. They move into the repos, so whoever writes the code can run them.
- **The runner (Q1):** `node:test` and `node:assert/strict`, both part of Node. `node --test` finds and runs the files, `--watch` reruns them on a change, `--test-name-pattern` runs one test, and a failed assertion shows what was expected against what came. *Rejected:* keeping the `check()` scripts (no watching, filtering or diffs); Vitest or Jest (packages, for what Node already does).
- **The DOM (Q2):** jsdom, with its types, as dev dependencies — tools, like TypeScript and Vite, so the rule of no third-party packages still holds for what ships. *Rejected:* happy-dom (lighter, but less complete where the suites need it: dialogs, focus).
- **Where they live (Q3):** `tests/` in each repo, for the code it checks. Mana's suites import the build (`#!`, through the package's `imports`), so its `npm test` builds first (`pretest`); Ledger's run its TypeScript as it is, and need Mana built.
- **Setup (Q4):** *revised 2026-11-08.* The suites each start their DOM differently — their own markup, and often a URL for the router — so instead of one `--import` setup, `tests/support/dom.mjs` gives `useDom(html, options)`: a jsdom window, with what the code expects (`window`, `document`, `Node`, `HTMLElement`, the events…) put on `globalThis`, and `sessionStorage` when there's a URL (jsdom refuses it without one). `tests/support/check.mjs` gives `check(label, ok, detail)`: a node:test test that passes when the check held, else fails with the detail — the condition is worked out when it's called, so a suite still reads top to bottom. Ledger's `tests/support/paths.mjs`, loaded with `node --import`, resolves `@/` as Vite does (`registerHooks`): `@/api/stub` to src/api/stub.ts, `@/router` to src/router/index.ts.
- **Fixtures:** ten of Mana's suites use Ledger's sign-in page and its components as real markup. They read copies in `tests/fixtures/` — Button, TextField and AppLogo as they are (they import only `@ighx/mana`), and the templates of SignIn, Register and App — so Mana's tests don't reach into Ledger's folder, and don't change when Ledger does.
- **The language (Q5):** *revised 2026-11-08.* JavaScript for now (`*.test.mjs`): typing 5,400 lines of tests to Mana's strict settings is a task of its own. `tests/tsconfig.json` is ready for TypeScript tests — `checkJs` off until then, so the JavaScript ones aren't flagged.
- **Real browsers (Q6):** left out for now — Playwright is a large dependency, and jsdom covers the logic; layout, printing and downloads are checked in a browser by hand.
- **Moving them (Q7):** *revised 2026-11-08.* Claude converted all 69, by a script applying the same few changes to each — the DOM's setup and `check()` from the helpers, the summary line gone, paths to the fixtures, `#!` as `@ighx/mana` in Ledger — and nothing else.
- **Waiting (2026-11-08):** Ledger's suites waited fixed times (`wait(700)`) for the stub's 600 ms answers — slow when the machine was idle, and short when it was busy, failing a check that should pass. Now the stub has two more fields: `delay`, how long an answer takes (600 ms in the app; the suites set 200), and `pending`, how many answers are on their way. `tests/support/settle.mjs` gives `settle()`: it waits until none are pending, and still none a moment later (an answer often sets off the next request). `tests/support/until.mjs` gives `until(condition)`, asked every 5 ms, for what settle() can't see: a page part-way through loading (its placeholder), or a search whose 300 ms pause hasn't passed yet. Waits of 60 ms or less stay: shorter than the delay, they always come before the answer (Node fires timers in the order they're due). Neither helper fails on its own; when it gives up (after 5 or 2 seconds), the next check fails, saying what it found. `check()` adds the suite's file and line to a failure. The export suite unreferences `download()`'s minute-long timer, which kept its process alive for a minute.
- **Speed:** Mana's 45 suites take about 4 seconds; Ledger's 24 about 50 (they were 90), and the same with every suite at once on a busy machine — checked twice that way and twice as `npm test` runs them.
- Verified: every check the old suites made, in their new form — Mana's 1,178 and Ledger's 704 — passes with jsdom 29, and Mana's in Wesley's own folder.

## Across several problems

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

---

## Ledger modules

### Dashboard — as built
*Built 2026-11-01, in six steps, from the dashboard wireframe.*

- **Layout (D1):** `AppLayout` puts a sidebar beside its nested `<RouterView>`; links go by route name and mark the current section by prefix. Under 640px the sidebar is a drawer behind a Menu button (`aria-expanded`), closed by navigating. The other sections (`accounts.index`, `transactions.index`, `transactions.create`, `transactions.show`, `reports.index`, `settings`) share a placeholder view.
- **Data:** one stub call, `api.dashboard(period)`, loaded with `resource()`; amounts in the currency's minor units, so sums stay exact. The first load shows placeholders; a period change keeps the last figures, dimmed and busy; a failure shows a message with Try again in place (D10). `api.stub.failDashboard` simulates the failure.
- **Figures (D2–D4):** this month, quarter or year (radios with `m-model`), each figure against the period before. `src/utilities/format.ts` writes money (`GH₵ 42,318.75`, a real minus for money out), changes (`▲ 12.4% vs last month`), dates and months.
- **Chart (D6):** `src/shared/chart.ts` works out a bar chart's geometry (a tidy scale, gridlines, a titled bar per series per month), drawn as SVG — in the page's own template at first, by `components/BarChart` since C12 (2026-11-02). `useMediaQuery()` draws it narrower on phones.
- **Owed (D7)** and **recent transactions (D8):** the receivable and payable balances; the five latest entries in a table, each description opening its entry (`transactions/{id}`, `where: { id: "\\d+" }`).
- **First run (D9):** an organization with no entries sees a checklist instead (confirm the email, review the chart of accounts, record the first transaction), without the period switch. The stub treats a registered account, or one whose email starts with "new", as new.
- **Currency (D5):** a Currency field on Create account (`CURRENCIES`, cedis by default); the user and the stub's organization keep it, and the dashboard shows the organization's currency.
- Verified with `ledger-layout` (10), `ledger-dashboard` (23), `ledger-setup` (13), `ledger-pages` (29) and the other Ledger suites, and screenshots at desktop and phone widths.

### Accounts — as built
*Built 2026-11-02, in five steps, from the accounts wireframe. The account's page came before archiving (step 4), since Archive's buttons live on it.*

- **Types (G1):** `src/shared/accounts.ts` has `ACCOUNT_TYPES` (label, sub-types, whether the type may have its own currency) and `ACCOUNT_TYPE_ORDER`.
- **Data:** the stub's `api.accounts()` builds the chart from the template (`TEMPLATE`, 29 accounts with balances for an established organization, 27 at zero for a new one) and keeps it, with added and changed accounts, for the session. `createAccount()` and `updateAccount()` refuse what a real API would, on the field it's about: a missing or taken name, a taken code, a sub-type not the type's, a foreign currency on a type that can't have one, and a change of type, sub-type or currency once an account has entries. `api.stub.failAccounts` simulates a failed load.
- **Store:** `useAccounts()` holds the chart (`resource()`, while someone's signed in), with `find`, `create` and `update`, each of which reloads it. The list and the dialog share it, so the list doesn't reload on coming back to it.
- **List (G8, step 1):** grouped by type with each type's total, ordered by sub-type then code; foreign accounts show their own balance with the base one under it (G7); System and Archived tags; search by name or code; Show archived; placeholders while loading, a message with Try again on failure. A name opens the account's page.
- **New and Edit (G4, step 2; pages since 2026-11-02):** first `AccountDialog`, a native `<dialog>` opened with `m-model` (C15); now `views/AccountForm` at `/accounts/new` ("accounts.create") and `/accounts/{id}/edit` ("accounts.edit"), laid out and worded like the journal form: a full-width card, type, sub-type and code in a row, then the name (across, when the type has no currency) and the currency, then the description; "Edit <name>"; Save account or Save changes; no Archive or Delete (they're on the account's page). Type, sub-type (reset to the type's first on a type change), name, an optional code with "Next free" (`suggestCode()`: the sub-type's highest code plus 10, else the type's, skipping taken ones), a currency for assets and liabilities, and a description. It fills in once the chart is in (and for another account), not when the chart reloads, so what's typed stays — two `watch()`es (R15). Editing an account with entries locks its type, sub-type and currency, with a note saying why; a system account says it can be renamed but not archived or deleted. The API's answers show on their field, anything else as a toast. Saving opens the account's page; Cancel and the back link go to the list (new) or the account's page (edit).
- **Account's page (G9, step 3):** `views/Account` at `/accounts/{id}` (lazy), reading the account from the store: name with code, System and Archived tags; type · sub-type · currency; Balance today, with the base currency's under it for a foreign account (G7); the description, or None yet with Add one; Edit, a link to its Edit page. The entries are a placeholder under the table's column heads until Transactions. An id not in the chart says so, with the way back; a failed load shows Try again.
- **Archive, delete, restore (G5, step 4):** the stub's `archiveAccount`, `deleteAccount` and `restoreAccount` refuse a system account, deleting one with entries, and an account that's gone; the store's `archive`, `remove` (`delete` is a keyword) and `restore` reload the chart. On an account's page, Archive (with entries) or Delete (without) sits beside Edit (the Edit page offered it too until 2026-11-02, when it came to match the journal form); either opens `ArchiveAccountDialog`, a `<dialog role="alertdialog">` that says what will happen and emits `archived` or `deleted`. An archived account's page stays, tagged, with Restore; a deleted one's goes back to the list. Show archived gives each archived row Restore. Success shows on the page, not as a toast: Ledger's toasts are for errors and clear on navigation.
- **Review banner (G10, step 5):** the stub remembers `chartReviewed` with the organization (a registered one starts unreviewed, an established one counts as reviewed); `api.accounts()` says whether the chart is `reviewed`, and `markChartReviewed()` ticks it off. Until then the list shows the template's banner with Done reviewing (the store's `markReviewed()`); the dashboard, kept alive and reloading on return, then shows its checklist step done. The session's chart is keyed by whether the organization is new and its currency only, so reviewing it doesn't start it again from the template.
- Verified with `ledger-accounts` (88 checks) and screenshots: the confirmation as a real modal in Chromium, the account's page and the New and Edit pages at desktop and phone widths.

### Transactions — as built
*Built 2026-11-02, in six steps, from the transactions wireframe.*

- **The stub's books (T12, step 1):** `src/api/sample.ts` makes a small trading business's year — an opening entry on 1 January 2026, then 264 entries to `SAMPLE_TODAY` (2 November): card, cash and mobile money sales, credit sales with VAT and their payments, stock bought on credit and paid for, the cost of goods sold, wages and what they withhold, rent, utilities, fees, a loan, the van's sale, two payments in dollars — by a fixed recipe with a seeded random, so it's the same every time. Every entry balances in cedis; no cash, bank or stock balance goes below zero. *Rejected:* entries contrived to reproduce the hand-written figures, which didn't agree with each other.
- **Entries in the API:** `Entry` (date, reference `JE-0001`…, description, lines of account, memo, debit and credit in the account's own currency, the rate for a line in another currency, who recorded and last changed it, and when). The session keeps the chart and the entries together; a new organization's start empty.
- **Worked out from them:** each account's balance in its own currency and in the base one (an account in another currency at the latest rate, G7), and whether it has entries (so archiving or deleting it, G5, follows what's recorded); the dashboard's figures for this calendar month, quarter or year to the stub's today, each against the same span of the period before (D2, D4), its six months, what's owed, and the five latest entries (the biggest line that isn't cash or bank names the account; money out of cash and bank is negative).
- A change of 0% reads "No change from last month".
- **The list (T6, step 2):** `views/Transactions` at `/transactions`; the stub's `entries(filters)` gives a page of 25, newest first, each row with the accounts it touches and its total, how many match, and how many there are in all (which decides "Nothing recorded yet", so the filters don't vanish while a filtered page reloads). The filters and the page are the URL's query, read into `EntryFilters` and written back with only what's set; fields follow the URL (back, forward, a link) and the URL follows the fields — `router.replace` for a filter, back on page 1; `router.push` for a page; the search after a 300 ms pause (a `watch` whose `onCleanup` cancels the timer). The account filter is the picker (C16), clearable. States: placeholder, the last page dimmed while the next loads, no matches (with Clear filters), couldn't load (Try again), and nothing recorded (first entry, opening balances). `fullDate()` writes "31 Oct 2026".
- **An entry's page and deleting it (T7, T5, step 3):** `views/Entry` at `/transactions/{id}`, from the stub's `entry(id)` (each line with its account and its base amounts, the totals, the rate's currency). A line in another currency shows its own amount with the base one under it, and the card the rate. The history line says who recorded and last changed it, and when (`moment()`: "27 Oct 2026 at 09:34"). Edit goes to `/transactions/{id}/edit`. `DeleteEntryDialog` (an alertdialog, C15) says what deleting does; `deleteEntry(id)` removes it, the accounts store reloads, and the list opens.
- **The journal form (T1–T4, T10, step 4):** `views/EntryForm` at `/transactions/new` and `/transactions/{id}/edit`, starting from the stub's `entrySetup()` (today, the next reference, the day the books start, the last rate per currency). Lines are iterated as `form.lines` (stable reactive objects), with what each reads — its currency, amounts, error — looked up by index from a computed list, so a keystroke doesn't rebuild a row. `parseAmount()` reads "1,250.50" leniently into minor units (null for anything else) and `amountText()` writes it back on leaving the field. Typing in a debit clears the credit (the handler gets `$event.target.value`, since it runs before m-model writes). A line in another currency brings in the rate (the last one used) and shows its base amount; the totals and the difference follow, and Save waits until it balances. `createEntry()`/`updateEntry()` check it all again (`checkEntry()`: description, date not before the books start, a unique reference, two or more lines on accounts that aren't archived — unless already on the entry — each a debit or a credit, one other currency at most with its rate, balancing in the base currency), record who did it (the signed-in user the app keeps) and when, and their answers show on their field.
- **An account's entries (T8, step 5):** `components/AccountEntries` on the account's page, from the stub's `accountEntries(id, { from, to, page })`: newest first, 25 to a page, debits and credits in the account's own currency, and the balance after each on the type's normal side — running from the first entry, whatever the dates. The dates and the page are the account page's query, as on the list; `src/utilities/query.ts` (`dateParam`, `pageParam`, `queryOf`, `sameQuery`) reads and writes them for both.
- **Opening balances (T9, step 6):** `views/OpeningBalances` at `/transactions/opening`, from the stub's `openingBalances()` (the day the books start, each asset, liability and equity account's balance in the opening entry, positive on its normal side; Opening balance equity itself left out) and `saveOpeningBalances()`, which keeps them as one opening entry — an asset's balance as a debit, a liability's or equity's as a credit — with the difference on Opening balance equity ("The difference"), replacing the one there was, or removing it when every balance is empty. The books can't start after the first entry. The difference shows as you type; a balance in another currency brings in a rate. The opening entry's Edit comes here. The dashboard checklist (D9) gains "Enter your opening balances"; its entry count leaves out the opening entry (`openingEntered` says whether there is one), so the checklist stays until the first real transaction.
- **Rows link by their description**, not their reference — in the list, on the dashboard (D8) and, when it's built, in an account's entries (T8), whose wireframe linked the reference: link text that says where it leads, and a bigger target (decided 2026-11-02).
- Verified with `ledger-books` (17 checks: the sample year, and the dashboard agreeing with the balances), `ledger-transactions` (35: the list, its filters in the URL, the picker), `ledger-entry` (20: an entry's page, deleting it, and its amounts coming off the accounts), `ledger-journal` (39: reading amounts, the form, a line in dollars, editing, and what the API refuses), `ledger-account-entries` (19: the running balance, dates and pages in the URL, other kinds of account, a new entry showing), `ledger-opening` (22: an established organization's opening entry as balances, correcting it, a new organization's, the checklist step), real Chromium (focus kept while typing, Tab through a line, tidying, balancing, saving, a phone's width), and `ledger-dashboard` and `ledger-accounts` with the new figures.


### Settings — as built
*Built 2026-11-03, in four steps, from the settings wireframe.*

- **The stub's organizations and people (S16, step 1):** the stub keeps a world in sessionStorage (`ledger:stub-world`): who's signed in (with a pending email, S3), their organizations with everyone in each (name, email, role) and the invitations waiting, and which one they work in. Each organization has its own name, base currency, fiscal year's first month, reference prefix and next number, and lock date, for the steps to come. Signing in puts you in Mensah & Sons Trading (the sample books; you own it, or have the role your email starts with — admin, accountant, viewer — with Kofi Boateng owning it then) with Kofi, Esi Owusu (accountant) and Yaw Asante (viewer) and an invitation waiting, and in Adjoa's Bakery (new) as an accountant; registering, or an email starting with "new", gives one new organization of your own. The books are kept per organization, so switching away and back keeps what was recorded. `stub.start({ isNew, currency, role })` starts afresh, for tests.
- **The user** (`User`) has `organizations` (each a `Membership`: id, name, base currency and your `role`), `organizationId` (the one you work in) and `pendingEmail`; the session store adds `organization` and `role`, and `update()` (S15, amending A8: what the API answers after a change replaces the user), `switchOrganization()` and `createOrganization()`. Role labels and descriptions are in `src/shared/roles.ts`.
- **Starting afresh (C19):** AppLayout's `<RouterView keep-alive="dashboard" :key="sessionStore.organization?.id">` rebuilds every page, kept dashboard included, on a switch; the accounts store's `resource()` reads the organization's id, so its chart reloads by itself.
- **The switcher (S12):** `components/OrganizationSwitcher` in the top bar, beside your name: the ARIA menu button pattern (`aria-haspopup="menu"`, `aria-expanded`; items `menuitemradio` with the current one checked); opening it focuses the current organization (the up arrow, the last item), arrow keys, Home and End move, Escape closes it back to the button, Tab or a click elsewhere closes it. Focus moves once the menu is on the page, through a `watch()` on its template ref, since a handler's writes reach the page after it ends (R5). Choosing another organization goes to the dashboard first, so a page with unsaved changes can ask (S4), then switches; New organization opens `/organizations/new` ("organizations.create", `views/OrganizationForm`): name and base currency, errors on their fields; creating it makes you its owner, switches to it and opens its dashboard with the first steps.
- Verified with `ledger-organizations` (31 checks: the stub's world, switching, creating, the switcher by mouse and keyboard, the pages starting afresh) and every earlier suite, and in real Chromium (9: the menu placed and focused, the keyboard, switching, creating, a reload, a phone's width; no console errors). Earlier suites now seed the new `User` and use `stub.start()`.
- **Settings' pages (S1, step 2):** `/settings` is a route whose `redirect:settings.profile` middleware (Laravel's `Route::redirect()`) opens Profile; `settings.profile`, `settings.organization` and `settings.books` are pages of their own. AppLayout unfolds them under Settings while a settings route shows — Profile, then the organization's name with Organization and Books for its owner and admins.
- **Roles on pages (S11):** `role:owner,admin` middleware (`router/index.ts`) sends anyone else to `/forbidden` (`views/Forbidden`: "You don't have access to this page", their role, and who can change it); the stub's `requireRole()` refuses them as a real API would.
- **Profile (S3, S10, S13):** `views/SettingsProfile`. Your details from the session's user; saving calls `updateProfile()` (a new name applies at once, in every organization; a new email becomes `pendingEmail`) and `update()`s the session, so the top bar follows. The pending change shows with Resend the link and Cancel the change (`resendEmailChange()`, `cancelEmailChange()`); opening the link (`verifyEmail()`, now applying a pending email) and the session's `verify()` reading the user again (`me()`) make it your email. Password: current, new and confirmation, checked as on sign-up, the API checking the current one (`changePassword()`). Your organizations with your role, "Current" on the one you're in, and Leave for those you don't own, confirmed (`leaveOrganization()`: never the owner, never your only one; leaving the one you're in moves you to another).
- **Organization (S14):** `views/SettingsOrganization`, from `organizationSettings()` through `resource()` reading the organization: name, base currency (the select locked, and the hint saying why, once there are transactions) and the fiscal year's first month. `updateOrganization()` answers with the user, which `update()`s the session: the switcher and the sidebar show a new name. The dashboard's `periodRange()` follows the fiscal year: This year from its first month, This quarter by its quarters, the period before the same span back.
- **Books (S7, S8):** `views/SettingsBooks`, from `bookSettings()`: the prefix and next number (the one set, or the one after the highest used), with a preview of the next reference; the lock date, with Clear; the books' start (the opening entry's date) with a link to Opening balances. `updateBooks()` refuses a prefix that isn't 1–8 letters, digits or dashes, a number whose reference is used, and a lock date after today, on their fields. The journal form uses them from step 4.
- **Saving (S15):** each form compares with what's saved (a `baseline`, set on loading and on saving) to turn Save changes on, and shows "Saved." until the next change.
- **Unsaved changes (S4):** `useUnsavedChanges(changed)` (`src/composables/unsaved.ts`) adds a leave guard (C18) that asks through `useConfirm()` while `changed()` is true, and a `beforeunload` listener for reloading or closing the tab, removed with the page. `useConfirm().ask({ title, text, confirm, cancel, danger })` gives a promise of the answer; `components/ConfirmHost`, in App beside the toasts, shows it as a native `<dialog>` alertdialog (C15), Escape or × answering no. Leave on Profile uses it too.
- Verified with `ledger-settings` (50 checks: the stub's endpoints and refusals, the fiscal year on the dashboard, each page, Leave, the leave guard and `beforeunload`, roles), every earlier suite (four at a time now, `run-all.sh`), and in real Chromium (7: the dialog modal with focus inside, Escape staying, the browser's prompt on reload, the drawer on a phone; no console errors).
- **Members (S5, S10, step 3):** `views/SettingsMembers` at `/settings/members` (`role:owner,admin`), from `members()`: everyone with their role and email, then the invitations waiting. A member's role is a select that applies at once (`changeRole()`), announced in a status line, the select put back on a refusal; Remove (`removeMember()`) and Make owner (`transferOwnership()`, the owner's alone, to an admin) are confirmed through `useConfirm()`. Nobody changes or removes the owner or themselves, and an admin doesn't touch another admin: the page hides what you can't do, and the stub's `manageable()` refuses it. Transferring updates the session (you become an admin). Each change answers with the list as it now is.
- **Inviting (S9):** `views/SettingsInvite` at `/settings/members/invite`: an email and a role (admin, accountant, viewer, as radio cards with `ROLES`' descriptions); `invite()` refuses someone already in or invited already, on the email. Leaving with an email typed asks (S4). Invitations last 7 days (`INVITATION_DAYS`); Resend starts them again (`resendInvitation()`), Revoke removes one (`revokeInvitation()`).
- **Accepting (S6, S9):** `views/Invite` at `/invite?token=…` ("invitation", open to anyone, on its own like the sign-in pages), from `invitation(token)`: signed in with the invited email, Accept (`acceptInvitation()`: you join with its role, work in it, and it's in your switcher) or Decline (`declineInvitation()`); signed out, Sign in to accept (`/login?redirect=…` back here) or Create an account (`/register?invite=…`: the email fixed, no organization or currency asked; `register()` with the invitation gives an account in that organization only, the email confirmed by the link); signed in as someone else, whose it is, with signing out to use that account; expired, whom to ask; a token that isn't one, that it isn't valid. The stub invites whoever's signed in to Osei Pharmacy as a viewer (`join-osei`; `old-osei` has expired) and Efua Darko to Mensah & Sons Trading (`join-mensah`); organizations you're only invited to aren't among your memberships.
- **Framework:** a `<select>` builds its options before its attributes (`ElementEntity`), so a bound `:value` finds its option when the select is rebuilt (an m-for row with a new value), as in Vue, which sets props after children (`select-value.mjs`, 5 checks).
- Verified with `ledger-members` (41 checks: the stub's members and invitations and their refusals; the page by role; inviting; transferring; accepting signed in, someone else's, expired, made up; signed out, creating an account from the invitation), every earlier suite, and in real Chromium (6: the role selects, changing one, accepting, a viewer refused, a phone's width; no console errors).
- **Roles across Ledger (S11, step 4):** the session store's `canRecord` is true for every role but viewer. A viewer gets no New journal entry (dashboard, Transactions), New account, Restore, "Done reviewing" banner, Edit, Archive or Delete (an account's page, an entry's page), nor the empty list's first entry and opening balances; the pages that record or change the books (`accounts.create`, `accounts.edit`, `transactions.create`, `transactions.edit`, `transactions.opening`) carry `role:owner,admin,accountant`. The stub's `requireRecorder()` refuses a viewer every change to accounts, entries, the chart's review and the opening balances ("Viewers can't change the books…"); `requireRole()` words its refusal by the roles it allows. The dashboard checklist lists only the steps the role can take: a viewer in a new organization only confirms their email, and is told the figures come once someone records something.
- **The lock date (S7):** `isLocked(date)` is a day on or before it. `checkEntry()` refuses such a date on "date"; `updateEntry()`, `deleteEntry()` and `saveOpeningBalances()` refuse an entry already locked (`requireUnlocked()`), and opening balances dated into the locked period. `EntryDetail` gains `lockDate` and `locked`; `EntrySetup` and `OpeningBalances` gain `lockDate`. The journal form and opening balances note a locked date under the field at once (red, `.lock-note`) and refuse it on saving; editing a locked entry, or opening balances already locked, shows a notice with Save off. A locked entry's page says so instead of Edit and Delete, pointing the owner and admins to Settings › Books.
- **References (S8):** `suggestedReference()` is the prefix and the next number as Books shows it (`booksOf()`), for the journal form and a new opening entry; `advanceReference()` moves a set next number past a reference recorded with the prefix and a number at or past it (with none set, the next follows the highest used anyway).
- **Unsaved changes (S4):** the journal form, the account form and opening balances use `useUnsavedChanges()`, comparing the form with a JSON snapshot taken when it filled in, and a `saved` flag set before leaving after a save. The journal form, kept between `/transactions/{id}/edit` and `/transactions/new`, no longer fills a new entry from the last one edited.
- **Framework:** a flush runs effects in the order they were made (R3, revised); `<RouterLink>`'s template has no whitespace inside its `<a>`, which a link in a sentence underlined.
- Verified with `ledger-access` (53 checks: a viewer's and an accountant's refusals, references and the next number, the lock date in the stub; a viewer's pages and refused routes, the checklist by role, the lock date on the pages, the leave guard on each form), `ledger-journal` (now asking before leaving), `flush-order` (5), every earlier suite (63 in all), and in real Chromium (13: the reference from Books, a locked date, the leave dialog and the browser's prompt, a locked entry and its edit page, a phone's width, a viewer's pages; no console errors).

### Contacts — as built
*Built 2026-11-03, as Reports' step 1, from the reports and contacts wireframe.*

- **The stub's contacts (K1, K5):** kept with each organization's books for the session (`StubContact`: name, kind, email, phone, terms, notes, archived); an established organization starts with `SAMPLE_CONTACTS` (src/api/sample.ts): Accra Wholesale, Kumasi Traders (14-day terms) and Tamale Stores, the wholesalers who buy on credit; Tema Supplies, the stock supplier; and Adom Traders (both), Harbor Studio and Volta Packaging with no lines. The sample's lines on Accounts receivable and payable name their contact, and a charge its due date (a sixth tuple element, `SampleParty`); the amounts are as before, so every figure stays. A new organization's start empty.
- **Lines (K4):** `EntryLine` gains `contactId` and `dueDate`. `isParty()` is a Receivables or Payables account; `isCharge()` a debit on Receivables or a credit on Payables. `checkParty()` refuses a line on a party account with no contact, an archived one (unless already on the entry), the wrong kind, or a charge without a due date or due before the entry's date — on "lines"; `partyLine()` keeps a contact only on a party account, and a due date only on a charge. `EntryDetailLine` gains the contact and due date, which an entry's page shows under the account, linking to the contact.
- **Ageing (P13, for K2):** `contactSide(books, id, side, today)` walks a contact's lines on Receivables or Payables oldest first, in the base currency, with the balance after each; their payments settle their oldest charges first, and what's left of each is bracketed by days past its due date (not yet due, 1–30, 31–60, 61–90, over 90); credit left over counts as not yet due. `contactOf()` adds `owes`, `owed` and `hasLines`. On SAMPLE_TODAY, Kumasi Traders' October sale is 9 days overdue; Tema Supplies' October stock isn't due yet.
- **Endpoints:** `contacts()`, `contact(id)` (the contact and their receivable and payable sides — each for the kind they are, or when lines are on it), `createContact()`, `updateContact()` (`checkContact()`: a name, unique; an email that's one; whole days from 0 to 365; a kind their lines don't rule out), `archiveContact()`, `restoreContact()` and `deleteContact()` (only one no line names), all but the reads for anyone who records (`requireRecorder()`).
- **Opening balances by contact (K6):** `OpeningAccount` gains `party` and `parties` (contact, amount, due date); `OpeningInput`'s amounts carry `parties`. `openingParties()` refuses a party account's balance without a split, a contact of the wrong kind, an amount that isn't above zero, a missing due date, or parts that don't add up; the opening entry gets a line per contact. The page shows a party account's balance as the sum of its rows — a contact picker, an amount and a due date (the books' start plus the contact's terms until changed) each, with + Add a customer (or supplier) and ×.
- **The picker (C16, generalized):** `components/Picker` is the combobox, choosing from `groups` of options (`src/shared/picker.ts`: id, code or null, name; `isPickerGroup` types the prop, C12), with `noun` for "No … match". `AccountPicker` passes the chart's accounts by type; `ContactPicker` (`kind`: customer or supplier) the contacts of that kind and those who are both, archived ones left out, in name order.
- **The store (`stores/contacts.ts`):** `list` through `resource()` reading the organization's id (C19), `find()`, and `create`, `update`, `archive`, `restore` and `remove`, each reloading it; the journal form and opening balances reload it after a save.
- **Pages:** `views/Contacts` at `/contacts` (search by name, email or phone; a kind filter, those who are both under either; Show archived with Restore; what each owes or is owed); `views/Contact` at `/contacts/{id}` (details, notes, each side's total and brackets as at today, its lines with the balance after each, each opening its entry; Edit, then Archive, Delete or Restore, confirmed through `useConfirm()`); `views/ContactForm` at `/contacts/new` and `/contacts/{id}/edit` (`role:owner,admin,accountant`; name, kind as radios, email, phone, terms, notes; the API's answers on their fields; unsaved changes ask, S4). Contacts is in the sidebar between Transactions and Reports. `CONTACT_KINDS` (src/shared/contacts.ts) labels the kinds.
- **The journal form:** a line on a party account opens a dashed box under its account and memo: the contact picker (Customer or Supplier) and, for a charge, Due — the entry's date plus the contact's terms ("14 days on, Kumasi Traders' terms.") until it's typed (`FormLine.due`, "" until then). Saving checks them on the line ("Choose the customer.").
- Verified with `ledger-contacts` (46 checks: the sample's contacts and balances, a customer's and a supplier's sides, the checks on a contact and on party lines, ageing oldest first, archiving and deleting, a viewer refused, opening balances by contact; the list, its search and kind filter, a contact's page, New contact with its leave guard, Delete, a Receivables line in the journal form, opening balances by customer), `ledger-entry` and `ledger-layout` updated, every earlier suite (64 in all), and in real Chromium (6: the list, customers only in the picker, the due date from terms, phone widths; no console errors).

### Reports — as built
*Built 2026-11-03 to 2026-11-07, in seven steps, from the reports and contacts wireframe. Step 1 is Contacts (above).*

- **Periods (P3, P4, step 2):** `profitAndLoss({ period, from, to, compare })` and `balanceSheet({ asAt, compare })`. `reportRange()` turns a preset into whole months, quarters and years following the fiscal year (S14) — this and last month, quarter and year — or year to date (the fiscal year's start to today), or a custom span; the period before is the month, quarter or year before (for year to date, as far into the fiscal year before; for a custom span, as many days just before), last year a year earlier (`shiftMonths()`, keeping the day or the month's last). A balance sheet compares with a month or a year before its day. Each report answers its `columns` (from–to, or a day) and whether anything was recorded in the first (P15).
- **Statements (P5):** a `StatementSection` per type, its `StatementGroup`s per sub-type in the type's order (empty ones left out), each `StatementRow` an account's amount per column on its type's normal side (G8), with totals; an archived account with nothing in any column is left out; a row with no account is worked out.
- **Profit and loss:** income (operating, other), cost of sales, gross profit, expenses (operating, other), net profit. The unrealised exchange gain over a period (`unrealisedGain()`: `revaluation()` — the accounts in other currencies at the latest rate less what they were recorded at — at its end, less the day before it starts) is a worked-out row under other income, or a loss under other expenses (P10).
- **The balance sheet:** assets, liabilities and equity at the day's balances, an account in another currency at the rate then (`accountTotals()` now gives `recorded` too). Profit before the fiscal year, with its revaluation, is "Earlier years' earnings" under retained earnings (only when there is some); this fiscal year's, with its unrealised gain, is "Current year earnings" (P9). Liabilities and equity together equal the assets in every column — checked today, a month before, with a fiscal year from July, and after a lower rate.
- **What a report covers, in the URL (src/shared/reports.ts):** `reportQuery()` and `reportQueryOf()` read and write `period`, `from` and `to` (custom only), `as-at`, `compare`, `summary=1` and `zeros=1`, leaving out the defaults (last month, today, nothing, every account). `components/ReportTools` shows the period (or As at), Compare with and the switches, and each change replaces the URL (`router.replace`); Custom… starts from the dates the report showed.
- **Rows (P5):** `sectionRows(section, { summary, zeros })` gives a section's heading, each sub-type's heading, accounts and subtotal (or, with Summary, its subtotal alone), and its total; zero accounts are left out unless asked for. A sub-type of one row named as it is (Inventory, Current year earnings), or a section of one sub-type named as it is (Cost of sales), shows its rows plainly. `lineRow()` is a line of its own (gross profit, net profit, total liabilities and equity).
- **The table (`components/ReportTable`):** a column per period or day, and Change (`percentChange()`: "+6.1%", "—") when there are two; amounts by `reportAmount()` (no symbol, a negative in brackets); headings across; an account's first amount links to its page with `from` and `to` (P6, T8), a worked-out one says "(worked out)". `rangeLabel()` writes the columns: "Oct 2026", "2026", "1 Jan – 2 Nov 2026", a day. On a phone the table tightens so the amounts stay in view.
- **Pages:** `views/ProfitAndLoss` and `views/BalanceSheet` at `/reports/profit-and-loss` and `/reports/balance-sheet`; `/reports` redirects to the first (`redirect:reports.profit-and-loss`), and AppLayout unfolds the reports under Reports while one shows (P2). Each loads with `resource()` reading the query: a placeholder, the last figures dimmed, Try again, "Nothing was recorded in …". The balance sheet says "✓ Assets equal liabilities and equity". Every role opens them (P14).
- Verified with `ledger-reports` (40 checks: labels and amounts, the query, every preset and comparison, profit and loss with its unrealised gain, the balance sheet with current year and earlier years' earnings under two fiscal years, an unrealised loss; the rows with Summary and zeros; the pages, their controls in the URL, drill-down links, empty periods, a viewer), `ledger-layout` updated, every earlier suite (65 in all), and in real Chromium (7: the redirect, Compare with in the URL, drill-down and Back, Summary, a phone's width with the amounts in view; no console errors).
- **The trial balance (step 3):** `trialBalance({ asAt, compare })` gives a `TrialRow` per account (type, sub-type, a debit or a credit per column) in code order by type: a balance-sheet account's whole balance on the day (at the rate then), an income or expense account's since the fiscal year started; after equity, "Earlier years' earnings" (profit before the fiscal year, with its revaluation), and after income, the year's unrealised exchange gain (or loss), both worked out and only when there is some — so debits equal credits, today and with a fiscal year from July. `views/TrialBalance` at `/reports/trial-balance` lists them with Debit and Credit (a pair per compared day) and the totals, "✓ Debits equal credits"; Summary nets each sub-type's accounts into one balance; zero accounts are left out unless asked for; an account's amount opens its entries to that day.
- **The general ledger (step 3):** `generalLedger({ period, from, to, accountId })` gives each account with a balance or lines in the period (or the one asked for), in code order: its opening balance (income and expenses from the fiscal year's start), its lines oldest first with the balance after each, its debits and credits, and its closing balance, in its own currency on its type's normal side. `views/GeneralLedger` at `/reports/general-ledger` shows a table per account, its name opening its entries for the period ("(in USD)" for one in another currency), each line its entry. `ReportTools` gains Account (the account picker, clearable), kept as `account` in the URL by `reportQuery()`.
- Verified with `ledger-ledgers` (27 checks: the trial balance's sides, worked-out lines, order and totals under two fiscal years; the general ledger's balances, normal sides, currencies, one account, an empty period; the pages, Summary, zeros, Compare with, the Account filter in the URL), `ledger-reports` updated, every earlier suite (66 in all), and in real Chromium (4: the Account filter, phone widths with the amounts in view; no console errors).
- **Cash-flow classes (P11, amending G4, step 4):** `Account` and `AccountInput` gain `cashFlow` (`CashFlowClass`: operating, investing or financing; null for its sub-type's). `cashFlowBySubType()` (src/shared/accounts.ts): fixed assets investing, loans and equity financing, the rest operating; `choosesCashFlow()`: only a balance-sheet account that isn't cash or bank chooses — income and expenses are always operating. `checkAccount()` refuses a class elsewhere, on "cashFlow", and keeps one that's the sub-type's own as null. The account form shows "In the cash flow statement": "Investing (as its sub-type)" then the other two.
- **The cash flow statement (step 4):** `cashFlow({ period, from, to, compare })`, the direct method: in each entry with cash or bank lines, every other line accounts for the opposite of its own base amount, so they make up the cash that moved; these are summed per account and grouped by `cashFlowOf()` (its override or its sub-type's) into operating, investing and financing, each with its net. Moves between cash accounts make up nothing; the opening entry isn't a flow — its cash is cash at the start. Cash at the start (the day before, plus the opening entry's when it's in the period) and at the end are the cash accounts' balances at the rate then; the difference the flows don't explain is the effect of exchange rates. `views/CashFlow` at `/reports/cash-flow`, through `ReportTable` (its first column "Cash paid to or received from"): the start, each class's heading, accounts and net, the net change, the exchange effect (worked out), the end; Summary leaves each class's net alone. `ReportTools` now takes `summary` and `zeros` separately (cash flow has no zero balances); `ReportTable` takes a `heading`.
- **The VAT summary (P12, step 4):** `vatSummary({ period, from, to, compare })` gives each account under the Tax sub-type (an archived one only with lines) its credits as collected, its debits as paid (input tax, and payments to the tax office), and the net, per column, with totals. `views/VatSummary` at `/reports/vat`: Collected, Paid, Net (and the net of each compared period), "To pay" — or "To reclaim" for a negative net — and a line saying what the columns are; an amount opens the account's entries for the period. No Summary or zero balances.
- Verified with `ledger-cashflow` (26 checks: classes by sub-type and where they're chosen; cash flow adding up from start to end in both columns and year to date, its classes, transfers and the opening entry left out, the exchange effect, overriding a class and choosing the sub-type's; the VAT summary's figures and comparison; the pages, Summary, links, the account form's select), `ledger-reports` updated, every earlier suite (67 in all), and in real Chromium (5: cash flow year to date, the VAT summary, the account form, phone widths with the amounts in view; no console errors).
- **Ageing (P13, step 5):** `ageing({ side, asAt })` (`AgeingSide`: Receivables or Payables) gives each contact with something owed on that side as at the day — `contactSide()` with `upTo`, so only lines dated by then count — in name order, with the totals and the side's accounts' balance on the day. `views/Ageing` serves both `/reports/aged-receivables` and `/reports/aged-payables`, the route's `meta.side` saying which: As at only; Customer (or Supplier), the five brackets and Total, a Totals row, and "✓ Agrees with Accounts receivable's balance on …" — or, when a line names no contact, a notice saying the balance differs. A name opens the contact's page. On a phone the name stays in view (sticky) while the brackets scroll.
- Verified with `ledger-ageing` (13 checks: today's receivables and payables, an earlier day, before the books start, a customer's payment settling their oldest charge first across every bracket, name order, totals agreeing; the pages, As at in the URL, links, suppliers, an empty day), `ledger-reports` updated, every earlier suite (68 in all), and in real Chromium (4: switching between the two, a name opening the contact, a phone's width; no console errors).
- **Export: the sheet and CSV (P7, step 6):** a report leaves as a `ReportSheet` (src/exports/sheet.ts): title, subtitle (organization, period or day, currency), file name, currency, columns, and rows each a heading, row or total of text and amounts (minor units). Each report builds its own: the statements through `statementSheet()` (src/shared/reports.ts: Code, the heading, a column per period, Change when compared); the trial balance a Debit and Credit pair per day; the general ledger a heading per account, its opening balance, lines and closing balance (each in its own currency); the VAT summary and ageing as their tables. `csvOf()` (src/exports/csv.ts) writes RFC 4180 CSV — the title, the subtitle, a blank line, the columns, the rows; quoting cells with commas, quotes or line breaks; CRLF; a byte order mark so Excel reads "₵" — with amounts as `plainAmount()` ("-1250.50"). `fileName()` names it from the report and its dates; `download()` hands it over through a Blob and a clicked link.
- **The Export menu (`components/ExportMenu`):** in `ReportTools`, given the report's `sheet` (typed by `isReportSheet`, C12); off while there's nothing recorded. The menu button pattern, as the organization switcher: opening focuses the first item, arrows, Home and End move, Escape returns to the button, Tab or a click elsewhere closes. Print or Save as PDF calls `window.print()`; CSV downloads the sheet.
- **Printing:** a print stylesheet hides the top bar, sidebar, banner, toasts, page heading and the report's controls, so the report card — its title and subtitle — heads the page; links print as text, wide tables at full width, rows don't split. The printed foot ("Printed from Ledger on 4 Nov 2026 by Ama Mensah") and "Page n of N" are the page's margin boxes (`@page { @bottom-left; @bottom-right }`, step 7), so they show on every printed page and never cover a row; the foot's text is the `--print-foot` custom property, which ExportMenu sets on the page while it's showing (and removes when it goes), so printing from the browser's own menu has it too. Margin boxes need Chromium (Chrome, Edge); a browser without them prints no foot. (Step 6 fixed a `.print-foot` element to the foot, which printed on the first page only and could cover a row.) The general ledger's tables are laid out fixed, so their columns line up from account to account.
- Verified with `ledger-export` (20 checks: plain amounts, CSV quoting and layout, file names; the menu and its keys, Print, the printed foot; each report's CSV — profit and loss alone and compared, the trial balance, the general ledger, the VAT summary, ageing, the balance sheet, cash flow — and nothing to export when nothing's recorded), every earlier suite (69 in all), and in real Chromium (4: a CSV downloaded with its name and figures, Print, the print stylesheet hiding all but the report; a printed PDF looked over; no console errors).
- **Excel files (P8, step 7):** `xlsxOf(sheet)` (src/exports/xlsx.ts) writes a workbook of one sheet as the six XML parts an .xlsx needs — content types, the package and workbook relationships, the workbook, the styles and the sheet — zipped by `zip()` (src/exports/zip.ts: stored, not compressed, each entry with its CRC-32 from `crc32()`, names in UTF-8). The title in row 1, the subtitle in row 2, the columns in row 4 (frozen, so they stay in view), the rows from row 5; text as inline strings; amounts as numbers (minor units over `10 ** minorDigits(currency)`), in the format `#,##0.00;(#,##0.00)`; headings and totals bold; each column as wide as its longest cell (8 to 60 characters). The sheet's `digits()` became the exported `minorDigits()`.
- **PDF files (P8, step 7):** `pdfOf(sheet, foot)` (src/exports/pdf.ts) writes PDF 1.4 in the built-in Helvetica and Helvetica-Bold (no fonts embedded), text in WinAnsi — "₵" isn't in it, so it prints "¢", and "−" prints "-". Ledger lays the table out itself from the fonts' character widths: each column as wide as its widest cell, A4 upright or, when that's too narrow, sideways; still too wide, the text columns are squeezed, then everything scaled. A column of amounts, or of percentages and "—" (Change), is right-aligned; nothing is clipped. The first page has the title and subtitle, later ones "(continued)"; the column headings and their rule repeat on every page; rules span the table; the foot (the printed-by line, as Print's) and "Page n of N" on each. ExportMenu's Excel .xlsx and PDF .pdf download them, named as the CSV. `download()` now lets the file's link go a minute later, since letting it go at once can cancel a download the browser hasn't started reading.
- Verified with `ledger-export` (31 checks: the zip's CRC-32 and layout; the .xlsx's parts, cells, styles and frozen headings; the PDF's cross-reference offsets, WinAnsi text, several pages, turning sideways, no clipping, the minus sign; both downloads from the menu; `--print-foot` set and removed), every earlier suite (69 in all), tsc, and in real Chromium (2: each report's Excel and PDF downloaded — opened with openpyxl, which read the amounts, format and frozen headings, and parsed strictly with pypdf and pdfplumber; the printed general ledger's foot and page number on all 8 pages; no console errors).

### Invoices and bills — as built
*Being built from 2026-11-08, from the invoices and bills wireframe: step 1 on 2026-11-08, steps 2 to 6 on 2026-11-09.*

- **Contacts' address and TIN (amending K1, step 1):** `Contact` and `ContactInput` gain `address` and `tin`, both optional; `checkContact()` trims them and puts the TIN in capitals, refusing one with anything but letters, digits and hyphens (`isTaxNumber()`: C0001234567, or a Ghana Card's GHA-123456789-0) on "tin". The sample's contacts with lines have both. The contact form has Address and TIN; a contact's page shows the TIN with their details and the address under them.
- **What invoices show (I9, step 1):** `OrganizationSettings` (and so `OrganizationInput`) gains `address`, `phone`, `email`, `tin` and `vatNumber`, empty for a new organization; the sample's has them all. `updateOrganization()` checks the email, the TIN and the VAT number (letters, digits and hyphens) on their fields, and keeps them trimmed, the numbers in capitals. Settings › Organization has them under **On invoices**; the page tidies the values as the API does before saving, so the reload brings back what it shows.
- **Numbers (I8, step 1):** `BookSettings` gains `invoicePrefix` and `nextInvoice` (INV-, from 1) and `creditNotePrefix` and `nextCreditNote` (CN-, from 1) — the next is the one set, or 1 while none is numbered. `updateBooks()` checks them as journal references (`isPrefix()`, `isNextNumber()`), and each kind's prefix must be its own, since an invoice's entry takes the invoice's number as its reference (I5). Settings › Books' journal references became **Numbers**: a row per kind with its prefix, next number and how the next reads.
- **Tax rates (I3, step 1):** a `TaxRate` is a name, a `rate` in hundredths of a percent (2000 is 20%, so sums stay exact), the Tax account its tax goes to (`accountId`; null only at 0%), `isDefault`, `archived` and `usedOn` (the lines using it: none until invoices and bills, `linesUsing()`). Each organization's books start with **VAT 20%** (the default, to 2100 VAT payable), **Zero-rated** (2100) and **Exempt** (none). `taxRates()` is for everyone in the organization (every line will pick one); `createTaxRate()`, `updateTaxRate()`, `archiveTaxRate()`, `restoreTaxRate()` and `deleteTaxRate()` for the owner and admins. `checkTaxRate()`: a name of its own; 0–100% to two places; a Tax account above 0%; once used, the percentage stays; there's always one default (setting one clears the others; the default can't be unset, archived or deleted; an archived rate can't become it). A rate in use is archived, not deleted.
- **Settings › Tax rates:** `/settings/tax-rates` ("settings.tax-rates", `role:owner,admin`), a sub-item after Books. A table of the rates — name (Default, Archived), percentage (`ratePercent()`: "2.5%"), account, lines — with Edit, and Archive, Restore or Delete as the rate allows, each confirmed. `components/TaxRateDialog` is New and Edit (a native dialog through m-model, C15): name, rate (`parsePercent()` reads "2.5" or "17.50%"), account (the Tax accounts, or none), default; the API's refusals show on their fields. `stores/taxRates` holds the rates for the page, the dialog and, later, the invoice and bill forms.
- **Phone fields:** the stylesheet now styles `input[type="tel"]`, which the contact form's Phone had been missing since Contacts.
- Verified with the new `taxrates` suite (34 checks: the percentages, the starter rates, every rule and role, the page and dialog), `contacts`, `settings` and `access` extended, every other suite (757 checks in all), tsc, and in real Chromium (the contact, Organization, Books and Tax rates pages and the dialog, at desktop and phone widths; no console errors).
- **The stub's invoices (I2, I5, I8, step 2):** a `StubInvoice` keeps the customer, date, due date, `pricesIncludeTax`, its `InvoiceLine`s (description, income account, quantity to three places, price in minor units, tax rate), notes, its number and entry once issued, and who saved and issued it. `lineFigures()` works a line out: its amount is quantity × price, rounded; before tax, the tax is the amount × the rate, rounded; including tax, the amount before tax is the amount × 10000 ÷ (10000 + rate), rounded, and the tax the rest. `invoiceFigures()` adds them up, the tax by rate. `invoiceOf()` answers an `Invoice` with what's owed — the customer's Receivables side (`settledSide()`, split out of `contactSide()`) settling their oldest charges first, as ageing does — and a status that isn't stored (`InvoiceStatus`): draft, issued (awaiting payment), part paid, paid, or overdue when something's owed past its due date (I7).
- **Drafts and issuing (I6, I8):** `createInvoice()`, `updateInvoice()` and `deleteInvoice()` (drafts only) and `issueInvoice()`, for anyone who records. `checkInvoice()`: a customer, not a supplier, who isn't archived (unless the invoice already has them); a date not before the books start; a due date on or after it; at least one line, each described, on an income account that isn't archived, with a quantity above 0 to three places, a price of 0 or more and a tax rate; a total above 0 — the line's refusals on "lines", "Line 2: …". Issuing refuses a date on or before the lock date (S7), takes the next number not yet used (`nextInvoiceNumber()`) and makes the entry (`invoiceEntry()`): "Invoice to Kumasi Traders", its reference the number, Receivables debited with the total, naming the customer with the due date (K4), each line's account credited with its amount before tax, and each rate's Tax account with its tax. `Entry.source` (`EntrySource`: the invoice's id and number) marks it; `updateEntry()` and `deleteEntry()` refuse it (`requireNoSource()`). Books' next invoice number follows the highest used, and `updateBooks()` refuses one already used. Journal references (JE-) count only journal entries. A tax rate's `usedOn` counts invoice lines, drafts' too.
- **The list (I11):** `invoices(filters)` (`InvoiceFilters`: `show` — all, draft, awaiting, overdue, paid — a search in the number or customer, issued from and to, page) answers 25 to a page, newest first, how many each tab would show with the other filters, what's owed and of it overdue, and today. `INVOICE_STATUSES` and `INVOICE_SHOWS` (src/shared/invoices.ts) label them.
- **The sample (I13, amended):** `sampleYear()` gives the year's entries and its invoices (`SampleInvoice`, `SampleInvoiceLine`, by account code and rate name): each month's sale on credit to a wholesaler is an invoice with one line, "Wholesale order, October", on 4000 Sales at VAT 20% (it was an entry with VAT at 16%), issued by the stub as INV-0001 to INV-0010 and paid by entries as before; Adom Traders has a draft, 40 packaging seconds at GH₵ 25.00. Receivables on SAMPLE_TODAY are GH₵ 6,649.80 (were 6,428.14); VAT payable, the VAT summary and the totals of the balance sheet and trial balance follow; cash doesn't change. The suites with the old figures were updated.
- **Pages:** Sales in the sidebar between Transactions and Contacts, unfolding to Invoices; `/sales` redirects there. `views/Invoices` at `/sales/invoices`: the owed line, the tabs as buttons (`aria-pressed`), search (waiting for typing to pause) and dates in the URL (T6), the table (number or Draft, customer, issued, due, total, owed, status with a word: "Due in 12 days", "9 days overdue"), the pager, New invoice. `views/Invoice` at `/sales/invoices/{id}`: number and status; customer, issued by, due; the lines (`quantityText()`), totals by rate ("Of which …" when prices include tax), paid and owed; notes; In the books (its entry's postings, linking to it) and History; Issue invoice, Edit and Delete draft (confirmed) on a draft.
- **The form (I2, I3):** `views/InvoiceForm` at `/sales/invoices/new` and `/sales/invoices/{id}/edit` (`role:owner,admin,accountant`; an issued invoice's says it can't be changed there): the customer (`ContactPicker`, customers), the date (today) and the due date (the date plus the customer's terms, "From Kumasi Traders' terms: 14 days.", until typed), Amounts are before or including tax; the lines — description, income account (`AccountPicker` gains `only`, typed by `isAccountType()`), quantity, price (tidied on leaving), tax rate (the default to start with; archived ones only when already chosen), its amount — with + Add line and ×, a wholly empty line ignored; the totals as typed by `invoiceTotals()` (src/shared/invoices.ts, the stub's sums); notes. A line's mistake shows under it as it's typed, or once saving is tried. Issue invoice saves and issues; if issuing is refused (the lock date, warned under the date), the draft stays saved and its page opens with a toast saying why. Save as draft; Cancel; unsaved changes ask (S4). The page is kept from Edit to New invoice, so it reloads the lock date when the invoice changes.
- **The entry in Transactions (I5):** an entry with a source says "Made by invoice INV-0010. It changes only through the invoice.", linking to it, with no Edit or Delete for anyone (and not the lock note); its edit address says the same, with the link, instead of the journal form.
- Verified with the new `invoices` suite (37 checks: the figures before and including tax, every check on an invoice, drafts, issuing and its entry, numbering, the lock date, the source refusing changes in Transactions) and `sales` suite (69 checks: the list, its tabs, search and dates; an invoice's page in each status; issuing and deleting a draft; the form — customers only, income accounts only, terms, totals as typed, line mistakes, drafts, Edit, issuing, the lock date, unsaved changes; the read-only entry; a viewer refused), `entry` and the suites with the sample's figures updated, every other suite (868 checks in all), tsc, and in real Chromium (the list, an invoice's page, the form and the entry at desktop and phone widths; no console errors).
- **Payments in the stub (I7, step 3):** `recordPayment(id, { date, amount, accountId, reference })`, for anyone who records, on an issued invoice with something owed. It refuses a date before the invoice's or on or before the lock date (S7), an amount that isn't a whole number of pesewas above 0 or is more than what's owed ("Only 6,649.80 is owed on INV-0010. A larger payment goes in Transactions…"), an account that isn't a cash or bank account in the base currency (I4) or is archived, and a reference over 60 characters — each on its field. Its entry takes the next journal reference (S8): "Payment from Kumasi Traders", the account debited (memo: the reference), Accounts receivable credited, naming the customer (memo: the invoice's number). `EntrySource.kind` is now "invoice" or "payment", both with the invoice's id and number; `requireNoSource()` refuses changing a payment's entry in Transactions ("This is a payment on invoice INV-0009: remove it there."). `removePayment(entryId)` takes the entry out, unless it's in the locked period. `Invoice.payments` (`InvoicePayment`: the entry and its reference, date, amount, account, reference, who recorded it), oldest first, from the payment entries' cash or bank lines.
- **Settling (I7):** `settledSide()` keeps what payments on an invoice paid apart, by invoice; each settles its invoice's charge first, and anything it can't settle there joins the pool, which settles the oldest charges first as before. Ageing, a contact's page and an invoice's owed all come from it, so they agree: Kumasi Traders paying part of a newer invoice leaves October's overdue one as it was.
- **The sample:** each wholesaler's monthly payment is recorded on the invoice it pays (`SampleEntry.pays`, the invoice's place in the year's invoices), so INV-0001 to INV-0009 each list one payment; January's, of the opening balance, isn't on an invoice. No figure changed.
- **The page:** an issued invoice with something owed has Record payment (anyone who records), opening `components/PaymentDialog` — a native dialog through m-model (C15), filled in afresh each time: what the customer owes on it; Date (today; a note when it's in the locked period); Amount (all that's owed, tidied on leaving, no more than that, checked before sending); Paid into (the cedi cash and bank accounts, a select); Reference (optional). The API's answers show on their fields. Beside the invoice, Payments lists each — day, account, its entry's reference linking to it, its reference — with Remove (confirmed: "its entry, JE-0256, comes out of the books, and what it paid is owed again"); none yet, it says a payment entered in Transactions settles the oldest invoices first. The side cards fit as many columns as there's room for.
- **A payment's entry in Transactions:** "A payment recorded on invoice INV-0010. To change it, remove it there and record it again.", linking to it, with no Edit or Delete; its edit address says the same instead of the journal form.
- Verified with `invoices` (15 new checks: the sample's payments and their entries, every refusal, a part payment and its entry, ageing agreeing, a payment settling its own invoice before an older one, paying the rest, removing, the lock date, a viewer) and `sales` (14 new: the dialog and its checks, recording, the Payments card, the entry read-only, Remove, paying in full, a viewer), every other suite (897 checks in all), tsc, and in real Chromium (the dialog, a part payment and a paid invoice at desktop and phone widths; no console errors).
- **Changing an issued invoice (I6, step 4):** `updateInvoice()` takes an issued invoice too, while nothing's paid on it (`requireChangeable()`: not void; owed equal to the total, so neither a payment recorded on it nor one entered in Transactions has settled any of it; its date out of the locked period, S7), refusing a new date in the locked period. It rewrites the entry in place (`invoiceEntry()` again): the same id and reference, who recorded it and when kept, `changedBy`/`changedAt` set; a new customer takes the receivable with them. The invoice gains `changedBy`/`changedAt`. A draft is told apart by having no number (a voided invoice has no entry either).
- **Voiding (I6):** `voidInvoice()`, under the same rule, takes the entry out and keeps the invoice with `voidedBy`/`voidedAt` and no `entryId`; its status is `void` (`InvoiceStatus`), nothing owed, no payments. It can't be changed, voided again, paid ("INV-0011 is void.") or deleted; a draft is deleted instead. Its number stays taken, so the next is the one after (I8). `InvoiceShow` and the list's counts gain `void`; `INVOICE_STATUSES` and `INVOICE_SHOWS` say "Void".
- **The sample (I13):** an order Tamale Stores cancelled, invoiced on 20 October (GH₵ 4,680.00) and voided on 22 October, is INV-0011 (`SampleInvoice.voided`); `bookedYear()` numbers it in date order but makes no entry for it, so no entry's id or figure changes. Books' next invoice is 12, and the Adom draft issues as INV-0012. The stub's header now lists tax rates, invoices and payments.
- **The pages:** an issued invoice that can change has Edit and Void beside Record payment (anyone who records); Void asks first ("Void INV-0013?" — its entry comes out, the customer no longer owes it; Void invoice or Keep it). Otherwise a notice says why: "It's paid…", "Something's paid on it…", or the books are locked up to the day. A voided one says when and by whom, that its entry came out and its number isn't used again; In the books says its entry was taken out; it has no actions, no Payments card, and its totals stop at Total; History adds "Last changed by…" and "Voided by…". The invoice form edits an issued invoice as "Edit INV-0013" (back to it), with a notice that saving rewrites its entry and only Save changes (Enter saves too, never issuing again); a void, paid or locked one shows why it can't be changed instead. The list shows a void invoice's owed as "—", "Voided 22 Oct 2026" under a struck-through tag, under a Void tab. The page reads the lock date from `entrySetup()`.
- Verified with `invoices` (14 new checks: the sample's voided invoice, editing an issued one and its rewritten entry, a new customer, the lock date both ways, the paid refusals including one settled from Transactions, voiding and everything refused after, its number not reused, a viewer) and `sales` (9 new: Edit and Save changes, Void with Keep it and Void invoice, the voided page and its edit page, a paid one's and a locked one's notes and edit pages), `access`, `books`, `settings` and `taxrates` updated for the new numbers, every other suite (920 checks in all), tsc, and in real Chromium (the list with its Void tab, editing an issued invoice, the void confirmation, a voided and a paid invoice, at desktop and phone widths; no console errors).
- **Credit notes in the stub (I1, step 5):** a `CreditNote` is made from an issued invoice: its `CreditNoteLine`s are the invoice's lines (`line`, the place on the invoice) with the quantities credited, at the invoice's prices, accounts, tax rates and before-or-including tax, so `invoiceFigures()` adds them up as it does an invoice; plus the date, a reason, `issuedBy`/`issuedAt`, and `voidedBy`/`voidedAt`. The books keep `creditNotes` beside the invoices. `createCreditNote(invoiceId, { date, reason, lines })`, for anyone who records, refuses a draft or void invoice, a date before the invoice's or in the locked period (S7), no reason or one over 200 characters, and on "lines" a quantity that isn't 0 or more to three places, more than a line has left ("Line 1: only 20 left to credit.", "…it's all credited already."), or nothing credited. It's numbered and in the books at once (no drafts): the next CN- number past any a credit note or entry has (`nextCreditNoteNumber()`; Books' next follows the highest used, and `updateBooks()` refuses one a credit note has), and its entry (`creditNoteEntry()`) is the invoice's reversed — each line's account and each rate's Tax account debited, Accounts receivable credited with the total, naming the customer, its reference the credit note's number. `voidCreditNote()` takes the entry out, unless it's in the locked period; it stays, `void`, its number taken. `creditNotes(filters)` (`CreditNoteShow`: all, issued, void; dates; a search in its number, its invoice's or the customer's; 25 to a page) and `creditNote(id)`; `stub.failCreditNotes`.
- **Settling (I1, I7):** `EntrySource` is now a union — an invoice's entry and a payment on it carry the invoice's id and number; a credit note's carries its own id and number and the invoice's id and number. `settledInvoice()` says which invoice an entry settles first (a payment's, or a credit note's invoice), so `settledSide()` treats a credit note as it does a payment recorded on the invoice: it settles that invoice first, and what's beyond what's owed joins the pool, settling the customer's oldest charges (a credit on a paid invoice lands on their other open ones). `requireNoSource()` refuses changing a credit note's entry in Transactions ("Credit note CN-0001 made this entry: void it there."). A tax rate's `usedOn` counts credit note lines too.
- **An invoice and its credit notes:** `Invoice.credits` (`InvoiceCredit`: the credit notes that aren't void, with their totals) and `Invoice.credited` (how much of each line they credit, to three places). An invoice with a credit note can't be edited or voided (`requireChangeable()`: "INV-0015 has a credit note, so it can't be changed."). Two simplifications for now: an invoice credited in full, owing nothing, shows as Paid; and the VAT summary (P12) counts a credit note's VAT under Paid, since it splits the Tax accounts by debit and credit — the net is right.
- **The credit form (`views/CreditNoteForm`):** Credit this invoice, at `/sales/invoices/{id}/credit` ("sales.invoices.credit", `role:owner,admin,accountant`), on any issued invoice with a line left to credit, paid ones too. The date (today; a note in the locked period) and the reason (printed on it); each line — description, price and tax rate, invoiced, how much credited already — with how many to credit now (0 to start, flagged at once beyond what's left, and counting for nothing until it's put right) and what that comes to; the totals as typed (`invoiceTotals()`); "INV-0010 then has … owed on it", and that a credit beyond that stays with the customer. Issue credit note goes back to the invoice; unsaved changes ask (S4); a draft, a void invoice or one with everything credited says why there's nothing to credit. It doesn't preview the CN- number, since Books' settings are for the owner and admins.
- **The pages:** the invoice's card is "Payments and credits", its credit notes after its payments, each linking to it; its totals' Paid row reads "Paid and credited" once there's one; a note says "It has a credit note, so it can no longer be edited or voided." Sales gains Credit notes after Invoices in the sidebar: `views/CreditNotes` at `/sales/credit-notes` (tabs, search and dates in the URL as the invoices list's; number, invoice, customer, date, total, status; none yet, it points to the invoices) and `views/CreditNote` at `/sales/credit-notes/{id}` (number and status; the customer, the invoice it credits and who issued it; the reason, lines and totals; In the books and History; Void, confirmed — "Void credit note" or "Keep it" — unless it's locked, which a note says; a voided one says when and by whom). A credit note's entry in Transactions says it was made by the credit note, crediting the invoice, linking both, with no Edit or Delete; its edit address says the same. The invoice's and credit note's pages reload the lock date when their id changes, since the page is kept from one to the next.
- Verified with `invoices` (17 new checks: crediting refused on a draft or void invoice, every check on its date, reason and lines, the lock date, CN-0001 and its entry, the invoice's owed, credits and credited, edit and void refused, tax rates' use, crediting the rest, a credit beyond what's owed settling other charges, the list, voiding and its lock date, numbers not reused, Books, a viewer) and `sales` (34 new: the credit form, its totals and mistakes, the leave guard, issuing, crediting the rest, nothing left to credit, a void invoice; the list, its tabs and search; a credit note's page, its entry read-only, the invoice's links, the lock date, Void with Keep it; the lock date reloading from one invoice to another; a viewer; a new organization), every other suite (971 checks in all), tsc, and in real Chromium (the credit form with a mistake, a credited invoice, the list, a credit note's page and its entry, at desktop and phone widths; no console errors).
- **Invoices and bills as one model (I1, step 6):** decided with Wesley on 2026-11-09 — a bill is a purchase invoice, so `Invoice` gains `kind` ("invoice" or "bill"), as does `CreditNote`, and one set of code serves both. In the stub, `DOCUMENT_SIDES` holds what sets a bill apart — the contact it's with and the kind that can't be, the sub-type its total goes on (Receivables, debited; Payables, credited), which accounts its lines can use (income; expenses, and assets other than cash and bank and Receivables), and its words ("enter", "Bill from …", "it was paid from"). `documentLines()` makes any document's entry or its credit note's (the same turned round, the contact's line last); `checkInvoice()`, `invoiceOf()`, the list, payments and credit notes all take the kind. A draft is one with no entry that isn't void, since a bill has its supplier's number from the start. `EntrySource` gains `bill`, and a payment's or credit note's says which kind it's `on`. The exports are a thin pair for each: `bills()`, `bill()`, `createBill()`, `updateBill()`, `deleteBill()`, `enterBill()`, `voidBill()`, `supplierCreditNotes()`, `createSupplierCreditNote()`; `recordPayment()`, `removePayment()`, `creditNote()` and `voidCreditNote()` take either. `stub.failBills`.
- **Suppliers' numbers (I8):** `BillInput` and `SupplierCreditNoteInput` carry the supplier's own `number`; `checkSupplierNumber()` requires it, at most 40 characters, and refuses one that supplier has already used for another bill (or credit note) — "Tema Supplies' bill TS-4471 is already in." — on "number"; another supplier may use it. Their numbers never move Books' next invoice or credit note, which count only ours.
- **The sample (I13, amended again):** `SampleInvoice` gains `kind`, `number` and `pricesIncludeTax`; Tema Supplies' purchases are bills (`purchase()`), "Stock for resale" on 1200 Inventory at VAT 20% included, TS-4301 on, added after the invoices so the invoices keep their ids; `bookedYear()` numbers only invoices. Their GH₵ 21,714.09 of VAT comes off inventory and VAT payable (now a reclaim of GH₵ 20,605.79), so the opening entry's stock is GH₵ 30,000.00 against retained earnings (74,000.00) and inventory ends at GH₵ 2,160.41. Total assets on SAMPLE_TODAY are GH₵ 200,388.71; the trial balance GH₵ 447,313.00 a side; the third quarter's VAT summary is to reclaim GH₵ 5,622.49. Journal references count 20 fewer entries (the next is JE-0236); entry ids, profit and cash don't change. Tema's monthly payment covers last month's two bills, more than a payment recorded on one may be, so it stays an entry, settling their oldest first.
- **The pages (I11):** the invoice pages serve bills too, each Purchases route's meta saying `kind: "bill"` (`kindOf()`); `DOCUMENT_TERMS` (src/shared/invoices.ts) holds what each kind's pages call things and its routes — "Enter bill", "Supplier's number", "Dated", "You owe", "Paid from", expense or asset accounts. Purchases in the sidebar, after Sales, unfolds to Bills and Credit notes: `/purchases` redirects to `/purchases/bills`; `purchases.bills.index`, `.create`, `.edit`, `.credit`, `.show`, `purchases.credit-notes.index` and `.show`. The bill form asks for the supplier (suppliers only), their number, and lines on expense or asset accounts (AccountPicker gains `except`, sub-types to leave out); it has no notes. PaymentDialog takes the `kind` ("You owe Tema Supplies … on this bill.", Paid from); the credit form asks a bill's for the supplier's number. A credit note's page only shows one of its route's kind. Transactions says a bill made an entry ("Made by bill TS-4320, entered from the supplier's."), a payment is on a bill, or a supplier's credit note credits one, linking to them.
- Verified with the new `bills` suite (29 checks: a bill's checks and supplier's number, a draft, entering and its entry, Payables and VAT payable, edit and void, payments in a bill's words and settling the bill first, a supplier's credit note and its entry, the list, a viewer, failing) and `purchases` suite (39: the list, a bill's page and entry, Record payment from an account, New bill — suppliers only, the number, expense and asset accounts only, Enter bill, a duplicate number on its field, Save as draft and entering it — Edit and Void, crediting a bill and the supplier's credit notes' list, page and entry, kinds kept apart, a viewer, a new organization), `books` and `entry` extended, the suites with the sample's figures updated, every other suite (1,042 checks in all), tsc, and in real Chromium (the bills list, a bill's page, the bill form and crediting a bill, at desktop and phone widths; no console errors).

### Ledger's source folders
*Decided 2026-11-07.*

`src/` holds only the entry points, `main.ts` and `App.ts`; everything else is in a folder by what it is:
- **`api/`** — the stub API (`stub.ts`, with every type it answers in), `ApiError.ts`, and the sample organization's contacts and entries (`sample.ts`).
- **`assets/`** — the stylesheet.
- **`components/`**, **`views/`**, **`stores/`**, **`router/`** — as before.
- **`composables/`** — `use…` functions for setup(): `media.ts` (`useMediaQuery`), `unsaved.ts` (`useUnsavedChanges`).
- **`exports/`** — a report leaving Ledger (P7, P8): `sheet.ts` (`ReportSheet`, amounts, file names, `download()`), `csv.ts` (`csvOf()`, split out of the sheet), `xlsx.ts`, `pdf.ts` and `zip.ts`.
- **`shared/`** — each module's rules and lists (`accounts.ts`, `contacts.ts`, `roles.ts`, `reports.ts`), the app's events (`events.ts`), and the helpers behind a component (`picker.ts`, `chart.ts`).
- **`utilities/`** — general helpers: `format.ts` (amounts and dates), `query.ts` (the URL's query).

**No index files:** an import names the file (`@/api/stub`, `@/utilities/format`), as Ledger already did for components and stores. Imports stay sorted by path.
- Verified with tsc, every suite (69), and a Vite build.
