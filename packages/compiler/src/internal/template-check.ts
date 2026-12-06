import type {
  ScriptArrayPattern,
  ScriptArrowFunction,
  ScriptBlock,
  ScriptBody,
  ScriptCatch,
  ScriptComputedKey,
  ScriptDeclaration,
  ScriptDeclarator,
  ScriptFor,
  ScriptForIn,
  ScriptForOf,
  ScriptFunction,
  ScriptIdentifier,
  ScriptLabeled,
  ScriptMember,
  ScriptNode,
  ScriptObjectPattern,
  ScriptPatternDefault,
  ScriptPatternProperty,
  ScriptPatternTarget,
  ScriptProperty,
  ScriptSpread,
  ScriptStatement,
  ScriptValue,
  TemplateDirective,
  TemplateNode,
  TemplateTag,
} from "@mana-js/parser";
import { normaliseDirectiveSegment } from "@mana-js/parser/internal/directive";
import { isHTMLTag, isSvgTag } from "@mana-js/parser/internal/element";
import type ModuleBuilder from "#compiler/ModuleBuilder";

// A template as TypeScript checks it (F17): each of its expressions, copied where they're used, every name
// the template reads from its component made a property of `__ctx`, its context, so TypeScript checks each
// against the component's types; `m-if` as `if`, so what it tests narrows what's inside; `m-for` as a loop
// over what it iterates; handlers given their event; and each component tag's props, models and events
// checked against that component's. Only `mana-tsc` sees this: it's never run.

// The names a template reads from JavaScript itself, as Mana's evaluator gives them (its GLOBALS).
const GLOBALS = new Set([
  "Array", "BigInt", "Boolean", "Date", "Error", "Infinity", "Intl", "JSON", "Map", "Math", "NaN", "Number", "Object", "RegExp", "Set", "String", "Symbol", "console", "decodeURI", "decodeURIComponent", "encodeURI", "encodeURIComponent", "isFinite", "isNaN", "parseFloat", "parseInt", "undefined",
]);

// The node types a handler's value is called with the event in (Mana's DIRECTIVE_BEHAVIOURS.on.handler);
// anything else runs as statements, with the event as `$event`.
const CALLABLE = new Set(["arrowFunction", "function", "identifier", "member"]);

export interface TemplateCheckOptions {
  builder: ModuleBuilder;
  // The file's text, where the template's offsets are.
  source: string;
  nodes: readonly TemplateNode[];
  // The names the component's context surely has (a `<script setup>`'s bindings, its props and the `$`
  // names), or null when they aren't known; a name in neither is checked as the context's all the same.
  known: ReadonlySet<string> | null;
  // The bindings a component tag can be, by name (`Picker` for `<Picker>`).
  components: ReadonlySet<string>;
}

interface Reference {
  identifier: ScriptIdentifier;
  shorthand: boolean;
}

type AnyNode = ScriptNode | ScriptStatement | ScriptPatternTarget | ScriptValue;

function isNode(value: unknown): value is { type: string } {
  return typeof value == "object" && value != null && "type" in value && typeof value.type == "string";
}

function nodeOf<TType extends string>(value: unknown, type: TType): value is Extract<AnyNode | NonNullable<ScriptNodeParts>, { type: TType }> {
  return isNode(value) && value.type == type;
}

// The parts of a script that aren't ScriptNodes themselves, and the ones the walk below names.
type ScriptNodeParts = ScriptProperty
  | ScriptSpread
  | ScriptComputedKey
  | ScriptPatternProperty
  | ScriptDeclarator
  | ScriptCatch
  | ScriptDeclaration
  | ScriptBody
  | ScriptBlock
  | ScriptForIn
  | ScriptForOf
  | ScriptFor
  | ScriptLabeled
  | ScriptArrowFunction
  | ScriptFunction
  | ScriptMember
  | ScriptArrayPattern
  | ScriptObjectPattern
  | ScriptPatternDefault;

// The names a pattern declares.
export function patternNames(pattern: unknown): string[] {
  if(nodeOf(pattern, "identifier"))
    return [pattern.name];

  if(nodeOf(pattern, "patternDefault"))
    return patternNames(pattern.target);

  if(nodeOf(pattern, "arrayPattern"))
    return [...pattern.elements.flatMap(element => element ? patternNames(element) : []), ...pattern.rest ? patternNames(pattern.rest) : []];

  if(nodeOf(pattern, "objectPattern"))
    return [...pattern.properties.flatMap(property => patternNames(property.value)), ...pattern.rest ? [pattern.rest.name] : []];

  return [];
}

// The names a list of statements declares at its own level: `const`, `let`, and function declarations.
function declared(statements: readonly unknown[]): string[] {
  return statements.flatMap(statement => {
    if(nodeOf(statement, "declaration"))
      return statement.declarators.flatMap(declarator => patternNames(declarator.target));

    if(nodeOf(statement, "function") && statement.name)
      return [statement.name.name];

    return [];
  });
}

// Where a pattern reads values (its defaults, its computed keys), not the names it declares.
function patternReferences(pattern: unknown, scope: ReadonlySet<string>, found: Reference[]) {
  if(nodeOf(pattern, "patternDefault")) {
    patternReferences(pattern.target, scope, found);
    references(pattern.value, scope, found);
  } else if(nodeOf(pattern, "arrayPattern")) {
    pattern.elements.forEach(element => patternReferences(element, scope, found));
  } else if(nodeOf(pattern, "objectPattern")) {
    for(const property of pattern.properties)
      patternReferences(property.value, scope, found);
  }
}

// The names an expression or statements read that nothing inside them declares: what the component's
// context, or the template around them, gives.
export function references(value: unknown, scope: ReadonlySet<string>, found: Reference[] = []): Reference[] {
  if(Array.isArray(value)) {
    value.forEach(item => references(item, scope, found));
    return found;
  }

  if(!isNode(value))
    return found;

  if(nodeOf(value, "identifier")) {
    if(!scope.has(value.name))
      found.push({ identifier: value, shorthand: false });
  } else if(nodeOf(value, "member")) {
    references(value.object, scope, found);

    if(value.computed)
      references(value.property, scope, found);
  } else if(nodeOf(value, "property")) {
    if(nodeOf(value.key, "computedKey"))
      references(value.key.expression, scope, found);

    if(value.shorthand && nodeOf(value.value, "identifier")) {
      if(!scope.has(value.value.name))
        found.push({ identifier: value.value, shorthand: true });
    } else {
      references(value.value, scope, found);
    }
  } else if(nodeOf(value, "arrowFunction") || nodeOf(value, "function")) {
    const inner = new Set([
      ...scope,
      ...value.parameters.flatMap(patternNames),
      ...value.rest ? patternNames(value.rest) : [],
      ...nodeOf(value, "function") && value.name ? [value.name.name] : [],
      ...nodeOf(value.body, "body") ? declared(value.body.statements) : [],
    ]);

    value.parameters.forEach(parameter => patternReferences(parameter, inner, found));
    references(nodeOf(value.body, "body") ? value.body.statements : value.body, inner, found);
  } else if(nodeOf(value, "body") || nodeOf(value, "block")) {
    references(value.statements, new Set([...scope, ...declared(value.statements)]), found);
  } else if(nodeOf(value, "declaration")) {
    for(const declarator of value.declarators) {
      patternReferences(declarator.target, scope, found);
      references(declarator.init, scope, found);
    }
  } else if(nodeOf(value, "forIn") || nodeOf(value, "forOf")) {
    references(value.right, scope, found);
    references(value.body, new Set([...scope, ...patternNames(value.target)]), found);
  } else if(nodeOf(value, "for")) {
    const inner = new Set([...scope, ...value.init ? declared([value.init]) : []]);

    references([value.init, value.test, value.update, value.body], inner, found);
  } else if(nodeOf(value, "catch")) {
    references(value.body, new Set([...scope, ...value.param ? patternNames(value.param) : []]), found);
  } else if(nodeOf(value, "labeled")) {
    references(value.body, scope, found);
  } else if(!["break", "continue", "this", "literal", "number", "string", "regex", "keyword"].includes(value.type)) {
    for(const child of Object.values(value))
      references(child, scope, found);
  }

  return found;
}

// Whether statements `return` (outside the functions written in them).
function returns(value: unknown): boolean {
  if(Array.isArray(value))
    return value.some(item => returns(item));

  if(!isNode(value) || value.type == "arrowFunction" || value.type == "function")
    return false;

  return value.type == "return" || Object.values(value).some(item => typeof item == "object" && returns(item));
}

// `text-field` or `TextField` as the name a component's binding has.
export function componentName(tag: string) {
  return /^[a-z]/.test(tag) ? tag.replace(/(?:^|-)([a-z\d])/g, (_, letter: string) => letter.toUpperCase()) : tag;
}

// Writes a template's checks into `builder`, as statements: a block, for a function's body.
export function templateChecks(options: TemplateCheckOptions) {
  const { builder, source, known, components } = options;

  // An expression or statements, copied, each name the component gives read from `__ctx`.
  const code = (node: { start: number; end: number }, locals: ReadonlySet<string>) => {
    const insertions = references(node, locals)
      .filter(({ identifier }) => !(GLOBALS.has(identifier.name) && !(known?.has(identifier.name) ?? false)))
      .sort((a, b) => a.identifier.start - b.identifier.start);
    let at = node.start;

    for(const { identifier, shorthand } of insertions) {
      builder.copy(source.slice(at, identifier.start), at);
      builder.mark(shorthand ? `${identifier.name}: __ctx.` : "__ctx.", identifier.start);
      at = identifier.start;
    }

    builder.copy(source.slice(at, node.end), at);
  };

  const value = (directive: TemplateDirective) => directive.value?.node ?? null;

  // A listener. A function is passed what the event calls it with. Statements are checked where they stand,
  // so what an m-if around them narrowed stays narrowed, with what the event gives first as `$event` when
  // they use it; ones that `return` are checked in a function of their own instead. `on` says who listens:
  // the component (its event's name) or an element (the DOM event's name and the element's tag).
  const listen = (directive: TemplateDirective, locals: ReadonlySet<string>, on: { component: string } | { event: string; tag: string }) => {
    const node = value(directive);

    if(!node)
      return;

    if(CALLABLE.has(node.type)) {
      builder.add("component" in on ? `__manaOn(__manaTag, ${on.component}, (` : `__manaOnElement(${on.event}, ${on.tag}, (`);
      code(node, locals);
      builder.add("));\n");
      return;
    }

    const event = references(node, locals).some(reference => reference.identifier.name == "$event");
    const wrapped = returns(node);

    builder.add(wrapped ? "void (() => {\n" : "{\n");

    if(event)
      builder.add("component" in on ? `const $event = __manaEventOf(__manaTag, ${on.component});\n` : `const $event = __manaElementEventOf(${on.event}, ${on.tag});\n`);

    code(node, new Set([...locals, "$event"]));
    builder.add(wrapped ? ";\n});\n" : ";\n}\n");
  };

  const tag = (node: TemplateTag, locals: ReadonlySet<string>, skip: TemplateDirective | null, svg: boolean) => {
    const directives = node.parameters.filter((parameter): parameter is TemplateDirective => parameter.type == "directive" && parameter != skip);
    const loop = directives.find(directive => directive.name == "for");
    const slot = directives.find(directive => directive.name == "slot");
    let inner = new Set(locals);
    let closers = "";

    // `m-for="(item, index) in items"`: a loop over what Mana iterates, its aliases its entries.
    const iteration = loop?.value?.node;

    if(loop && nodeOf(iteration, "iteration")) {
      builder.add("for(const [");
      iteration.aliases.forEach((alias, index) => {
        builder.add(index ? ", " : "");
        builder.copy(source.slice(alias.start, alias.end), alias.start);
      });
      builder.add("] of __manaEach(");
      code(iteration.iterable, locals);
      builder.add(")) {\n");
      inner = new Set([...inner, ...iteration.aliases.flatMap(alias => patternNames(alias))]);
      closers = "}\n" + closers;
    }

    // What a slot passes its content: untyped, until components declare their slots (F17).
    const slotProps = slot?.value?.node;

    if(slot && nodeOf(slotProps, "identifier")) {
      builder.add("{ const ");
      builder.copy(slotProps.name, slotProps.start);
      builder.add(" = __manaSlotProps();\n");
      inner = new Set([...inner, slotProps.name]);
      closers = "}\n" + closers;
    }

    // An <svg>, and a lowercase tag inside one, is an SVG element, never a component (R13).
    const { name: tagName, tagName: written } = node.startTag;
    const element = isSvgTag(written, svg);
    const component = node.type == "component" && !element;

    builder.add("{\n");

    if(component) {
      const name = componentName(written);
      // A tag that isn't registered becomes an element when one goes by that name (`<Button>`), or may be a
      // custom element (`<date-picker>`); any other is a mistake, and a type error.
      const fallback = isHTMLTag(tagName) || /^[a-z][a-z\d]*(-[a-z\d]+)+$/.test(written);
      const lookup = fallback ? "__manaMaybeComponent" : "__manaComponent";

      builder.add("const __manaTag = ");
      builder.mark(components.has(name) ? `__ctx.${name}` : `${lookup}(${JSON.stringify(name)})`, node.startTag.start + 1);
      builder.add(";\n");
      builder.mark("__manaCheckProps(__manaTag, {", node.startTag.start + 1);

      // A prop given twice (`class` and `:class`, which Mana merges) is checked once; a repeat's expression
      // is checked on its own after.
      const given = new Set<string>();
      const repeats: NonNullable<ReturnType<typeof value>>[] = [];

      for(const parameter of node.parameters) {
        if(parameter.type == "attribute") {
          const key = normaliseDirectiveSegment(parameter.key);

          if(["key", "ref"].includes(parameter.key) || given.has(key))
            continue;

          given.add(key);
          builder.mark(` ${JSON.stringify(key)}: `, parameter.start);
          builder.mark(parameter.value == null ? "true" : JSON.stringify(parameter.value), parameter.start);
          builder.add(",");
        } else if((parameter.name == "bind" || parameter.name == "model") && !parameter.dynamic && value(parameter)) {
          const node = value(parameter);
          const name = parameter.name == "model" ? parameter.argument ?? "modelValue" : parameter.argument;
          const key = name ? normaliseDirectiveSegment(name) : null;

          if(!node || name == "key" || name == "ref")
            continue;

          if(key != null && given.has(key)) {
            repeats.push(node);
            continue;
          }

          if(key != null) {
            given.add(key);
            builder.mark(` ${JSON.stringify(key)}: `, parameter.start);
          } else {
            builder.add(" ...");
          }

          builder.add("(");
          code(node, inner);
          builder.add("),");
        }
      }

      builder.add(" });\n");

      for(const repeat of repeats) {
        builder.add("(");
        code(repeat, inner);
        builder.add(");\n");
      }
    }

    for(const directive of directives) {
      const node = value(directive);

      if(directive.dynamic) {
        builder.add("(");
        code(directive.dynamic.node, inner);
        builder.add(");\n");
      }

      if(directive.name == "for" || directive.name == "slot")
        continue;

      if(directive.name == "on") {
        const event = JSON.stringify(directive.dynamic ? "" : normaliseDirectiveSegment(directive.argument ?? ""));

        listen(directive, inner, component && directive.argument && !directive.dynamic
          ? { component: event }
          : { event: JSON.stringify(directive.dynamic ? "" : directive.argument ?? ""), tag: JSON.stringify(component ? "" : written) });
      } else if(directive.name == "model" && node) {
        // A model's target must be what a template can assign: a ref, a model prop, a reactive's property.
        code(node, inner);
        builder.add(" = ");
        code(node, inner);
        builder.add(";\n");
      } else if(node && !(component && directive.name == "bind" && directive.argument && !directive.dynamic && !["key", "ref"].includes(directive.argument))) {
        builder.add("(");
        code(node, inner);
        builder.add(");\n");
      }
    }

    children(node.children, inner, element ? written != "foreignObject" : svg);
    builder.add("}\n" + closers);
  };

  const children = (nodes: readonly TemplateNode[], locals: ReadonlySet<string>, svg: boolean) => {
    for(const node of nodes) {
      if(node.type == "interpolation") {
        builder.add("(");
        code(node.value.node, locals);
        builder.add(");\n");
      } else if(node.type == "conditional") {
        node.branches.forEach((branch, index) => {
          const test = branch.directive.value?.node;

          if(test) {
            builder.add(index ? "else if(" : "if(");
            code(test, locals);
            builder.add(") ");
          } else {
            builder.add("else ");
          }

          builder.add("{\n");
          tag(branch.tag, locals, branch.directive, svg);
          builder.add("}\n");
        });
      } else if(node.type == "component" || node.type == "element" || node.type == "artefact") {
        tag(node, locals, null, svg);
      }
    }
  };

  children(options.nodes, new Set(), false);
}

// What a view needs to hold the checks: the helpers they call, declared, typed by Mana's types. `local`
// is the type of the component's own `components`.
export function templateHelpers(local: string) {
  return [
    "import type { ComponentEventArgs as __ManaEventArgs, ComponentInputProps as __ManaInputProps, ElementEventOf as __ManaElementEvent, ManaComponents as __ManaComponents, TemplateContext as __ManaTemplateContext } from \"@mana-js/mana\";",
    `type __ManaLocalComponents = ${local};`,
    "type __ManaFirst<TArgs> = TArgs extends readonly [infer IFirst, ...unknown[]] ? IFirst : TArgs extends readonly [] ? undefined : TArgs extends readonly (infer IItem)[] ? IItem | undefined : undefined;",
    "type __ManaEntries<TSource> = TSource extends null | undefined ? never : TSource extends number ? [number, number] : TSource extends string ? [string, number] : TSource extends readonly (infer IItem)[] ? [IItem, number] : TSource extends ReadonlyMap<infer IKey, infer IValue> ? [IValue, IKey, number] : TSource extends Iterable<infer IItem> ? [IItem, number] : TSource extends object ? [TSource[keyof TSource], Extract<keyof TSource, string>, number] : never;",
    "declare function __manaContextOf<TBindings, TProps, TContext extends { emit: unknown }>(bindings: TBindings, props: TProps, context: TContext): __ManaTemplateContext<TBindings, TProps, TContext>;",
    "declare function __manaEach<TSource>(source: TSource): __ManaEntries<TSource>[];",
    "declare function __manaSlotProps(): any;",
    "declare function __manaMaybeComponent<TName extends string>(name: TName): TName extends keyof __ManaLocalComponents ? __ManaLocalComponents[TName] : TName extends keyof __ManaComponents ? __ManaComponents[TName] : null;",
    "declare function __manaComponent<TName extends (keyof __ManaLocalComponents | keyof __ManaComponents) & string>(name: TName): TName extends keyof __ManaLocalComponents ? __ManaLocalComponents[TName] : TName extends keyof __ManaComponents ? __ManaComponents[TName] : never;",
    "declare function __manaCheckProps<TComponent>(component: TComponent, props: __ManaInputProps<TComponent> & Readonly<Record<string, unknown>>): void;",
    "declare function __manaOn<TComponent, TEvent extends string>(component: TComponent, event: TEvent, handler: (...args: __ManaEventArgs<TComponent, TEvent>) => unknown): void;",
    "declare function __manaEventOf<TComponent, TEvent extends string>(component: TComponent, event: TEvent): __ManaFirst<__ManaEventArgs<TComponent, TEvent>>;",
    "declare function __manaElementEventOf<TEvent extends string, TTag extends string>(event: TEvent, tag: TTag): __ManaElementEvent<TEvent, TTag>;",
    "declare function __manaOnElement<TEvent extends string, TTag extends string>(event: TEvent, tag: TTag, handler: (event: __ManaElementEvent<TEvent, TTag>) => unknown): void;",
    "",
  ].join("\n");
}
