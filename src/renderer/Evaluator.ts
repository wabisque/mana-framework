import { unreachable } from "#internal/core";
import type { DirectiveDefinition } from "#internal/directive";
import { DIRECTIVE_DEFINITIONS } from "#internal/directive";
import {
  evaluateBinary,
  enumerableKeys,
  evaluateUnary,
  iterableOf,
  safely,
  spreadItems,
  spreadProperties,
  toNumeric,
} from "#internal/evaluation";
import { isScriptOperator } from "#internal/script";
import type {
  ScriptArrowFunction,
  ScriptAssignmentTarget,
  ScriptBody,
  ScriptFunction,
  ScriptIdentifier,
  ScriptMember,
  ScriptNode,
  ScriptNodeMap,
  ScriptObjectKey,
  ScriptPattern,
  ScriptPatternTarget,
  ScriptSpread,
  ScriptStatement,
  ScriptTry,
} from "#parser";
import type { Completion, ScriptEvaluatorMap } from "#renderer";
import type Environment from "#renderer/Environment";

// Works out a script tree's value by walking it against an environment (R10). No `new Function`, so a
// strict Content-Security-Policy is fine. It isn't a sandbox, though: templates are trusted code.
export default class Evaluator {
  // What an optional chain gives while it's still being walked once a `?.` has found null or undefined:
  // `a?.b.c` stops at `?.b` and skips `.c`. Members and calls pass it along; whatever takes the chain's
  // value turns it into undefined (see exec()). So `(a?.b).c` still throws, as in JavaScript.
  private static readonly skipped = Symbol("skipped");

  private static readonly evaluators: ScriptEvaluatorMap = {
    array(node, environment) {
      return Evaluator.list(node.elements, environment);
    },
    arrowFunction(node, environment) {
      return Evaluator.closure(node, environment);
    },
    // `=`, or an operator and `=`. `a += b` reads `a` and writes `a + b`, through one object and key. `a ??= b`
    // and the other logical ones only evaluate and write `b` when `a` doesn't decide the result, as in
    // JavaScript, so `a ||= b` writes nothing while `a` is truthy.
    assignment(node, environment) {
      const symbol = node.operator.slice(0, -1);

      if(isScriptOperator("binary", symbol))
        return Evaluator.assign(node.target, environment, read => evaluateBinary(symbol, read(), Evaluator.exec(node.value, environment)));

      if(!isScriptOperator("logical", symbol))
        return Evaluator.assign(node.target, environment, () => Evaluator.exec(node.value, environment));

      const reference = Evaluator.reference(node.target, environment);
      const current = reference.read();
      const decided = symbol == "&&" ? !current : symbol == "||" ? !!current : current != null;

      if(decided)
        return current;

      const value = Evaluator.exec(node.value, environment);

      reference.write(value);

      return value;
    },
    binary(node, environment) {
      return evaluateBinary(node.operator, Evaluator.exec(node.left, environment), Evaluator.exec(node.right, environment));
    },
    // Statements run in order, in a scope of their own for their declarations, until one returns. A body
    // gives what it returns: an event handler's body or a function's.
    body(node, environment) {
      const completion = Evaluator.run(node.statements, environment.extend(new Map()));

      return completion?.type == "return" ? completion.value : undefined;
    },
    call(node, environment) {
      return Evaluator.apply(node.callee, environment, () => Evaluator.list(node.arguments, environment), node.optional);
    },
    // Only the branch that's taken is evaluated, so only its reads are tracked.
    conditional(node, environment) {
      return Evaluator.exec(node.test, environment)
        ? Evaluator.exec(node.consequent, environment)
        : Evaluator.exec(node.alternate, environment);
    },
    function(node, environment) {
      return Evaluator.closure(node, environment);
    },
    group(node, environment) {
      return Evaluator.exec(node.expression, environment);
    },
    identifier(node, environment) {
      return environment.read(node);
    },
    literal(node) {
      return node.value;
    },
    // The right side is only evaluated when the left doesn't decide the result, so only its reads are tracked then.
    logical(node, environment) {
      const left = Evaluator.exec(node.left, environment);

      switch(node.operator) {
        case "&&":
          return left ? Evaluator.exec(node.right, environment) : left;
        case "||":
          return left ? left : Evaluator.exec(node.right, environment);
        case "??":
          return left ?? Evaluator.exec(node.right, environment);
        default:
          return unreachable(node.operator);
      }
    },
    member(node, environment) {
      const object = Evaluator.link(node.object, environment);

      if(object === Evaluator.skipped || (node.optional && object == null))
        return Evaluator.skipped;

      return Evaluator.property(object, node, environment);
    },
    // As in JavaScript: the callee, then the arguments; only a constructor can be called with `new` (R16).
    new(node, environment) {
      const callee = Evaluator.exec(node.callee, environment);
      const values = Evaluator.list(node.arguments, environment);

      if(typeof callee != "function")
        throw new TypeError(`${node.callee.source.trim()} isn't a constructor (at ${node.callee.start}).`);

      return Reflect.construct(callee, values);
    },
    // Properties in order, each key before its value. A property is defined, as JavaScript does, so a later
    // one replaces an accessor of the same key; a getter and a setter of one key make one accessor (R17).
    object(node, environment) {
      const result: Record<PropertyKey, unknown> = {};

      for(const property of node.properties) {
        if(property.type == "spread") {
          spreadProperties(result, Evaluator.exec(property.argument, environment));

          continue;
        }

        const key = Evaluator.objectKey(property.key, environment);
        const value = Evaluator.exec(property.value, environment);

        if(property.kind == "value") {
          Object.defineProperty(result, key, {
            value,
            writable: true,
            enumerable: true,
            configurable: true,
          });

          continue;
        }

        // The parser only gives an accessor a function, called with the object as `this`.
        if(typeof value != "function")
          continue;

        const existing = Object.getOwnPropertyDescriptor(result, key);
        const getter = function(this: unknown): unknown {
          return Reflect.apply(value, this, []);
        };
        const setter = function(this: unknown, input: unknown) {
          Reflect.apply(value, this, [input]);
        };

        Object.defineProperty(result, key, {
          get: property.kind == "get" ? getter : existing?.get,
          set: property.kind == "set" ? setter : existing?.set,
          enumerable: true,
          configurable: true,
        });
      }

      return result;
    },
    // A new RegExp each time, as a literal gives in JavaScript (R17).
    regex(node) {
      return new RegExp(node.pattern, node.flags);
    },
    // Each expression in turn; the value is the last one's.
    sequence(node, environment) {
      return node.expressions.reduce<unknown>((_last, expression) => Evaluator.exec(expression, environment), undefined);
    },
    string(node) {
      return node.value;
    },
    // What the function was called on, which its call put among its names (see closure()).
    this(node, environment) {
      return environment.read({
        type: "identifier",
        name: "this",
        source: node.source,
        start: node.start,
        end: node.end,
      });
    },
    // The text with each expression's value in its place, turned into text as JavaScript does (R16).
    template(node, environment) {
      return node.expressions.reduce(
        (text, expression, index) => `${text}${Evaluator.exec(expression, environment)}${node.quasis[index + 1] ?? ""}`,
        node.quasis[0] ?? "",
      );
    },
    unary(node, environment) {
      if(node.operator == "delete")
        return Evaluator.remove(node.argument, environment);

      return evaluateUnary(node.operator, Evaluator.exec(node.argument, environment));
    },
    // `++` and `--` (R16) read the target once (its object and key evaluated once, too) and write it plus or
    // minus one, giving the new value (prefix) or the old one as a number or a BigInt (postfix).
    update(node, environment) {
      const step = node.operator == "++" ? 1 : -1;
      let old: bigint | number = 0;

      const next = Evaluator.assign(node.argument, environment, read => {
        old = toNumeric(read());

        return typeof old == "bigint" ? old + BigInt(step) : old + step;
      });

      return node.prefix ? next : old;
    },
  };

  static exec(node: ScriptBody | ScriptNode, environment: Environment): unknown {
    const value = Evaluator.link(node, environment);

    return value === Evaluator.skipped ? undefined : value;
  }

  // Evaluates for a binding on the page. If it throws, the error is reported with where it came from
  // (`context`, such as `{{ serverError }}`) and the value is undefined, so one broken expression doesn't
  // take the page down. What it read before failing is still tracked, so it's tried again when that changes.
  static attempt(node: ScriptBody | ScriptNode, environment: Environment, context: string): unknown {
    try {
      return Evaluator.exec(node, environment);
    } catch(error) {
      console.error(`[mana] Couldn't evaluate ${context}:`, error);

      return undefined;
    }
  }

  // `target = value`, for assignments, m-model, `++` and `--`. As in JavaScript, a member target's object is
  // evaluated before the value, which is why the value comes from a callback; it's given a way to read the
  // target as it is, through the same object and key (R16). Writing through a ref or a reactive object
  // triggers whatever read it.
  static assign(target: ScriptAssignmentTarget, environment: Environment, produce: (read: () => unknown) => unknown) {
    const reference = Evaluator.reference(target, environment);
    const value = produce(reference.read);

    reference.write(value);

    return value;
  }

  // What an assignment's target refers to, worked out once: a name, or an object and a key (the object
  // evaluated now, before anything on the right, as in JavaScript). Reading and writing go through it.
  private static reference(target: ScriptAssignmentTarget, environment: Environment) {
    if(target.type == "identifier") {
      return {
        read: () => environment.read(target),
        write: (value: unknown) => environment.assign(target, value),
      };
    }

    // The parser refuses `a?.b = c`, but m-model's value is only an expression.
    if(target.optional)
      throw new TypeError(`Can't assign to an optional chain, "${target.source}" (at ${target.start}).`);

    const object = Evaluator.exec(target.object, environment);
    const key = Evaluator.key(target, environment);
    const { start } = target.property;

    if(object == null)
      throw new TypeError(`Can't set "${String(key)}" of ${object} (at ${start}).`);

    return {
      read: () => Reflect.get(Object(object), key, object),
      write: (value: unknown) => {
        if(!Reflect.set(Object(object), key, value))
          throw new TypeError(`Can't set "${String(key)}" (at ${start}).`);
      },
    };
  }

  // `delete object.key`: removes the property, giving true, as JavaScript does in strict mode, so one that
  // can't be removed throws. Through a reactive object, whatever read it updates. A skipped optional
  // chain (`delete a?.b` with `a` null) deletes nothing and gives true. The parser only lets a member through.
  private static remove(argument: ScriptNode, environment: Environment) {
    if(argument.type != "member")
      return true;

    const object = Evaluator.link(argument.object, environment);

    if(object === Evaluator.skipped || (argument.optional && object == null))
      return true;

    const key = Evaluator.key(argument, environment);

    if(object == null)
      throw new TypeError(`Can't delete "${String(key)}" of ${object} (at ${argument.property.start}).`);

    if(!Reflect.deleteProperty(Object(object), key))
      throw new TypeError(`Can't delete "${String(key)}" (at ${argument.property.start}).`);

    return true;
  }

  // Runs an m-on handler with what the event gave: a DOM event, or what a component emitted (C3). It runs
  // untracked (it isn't a binding), and inside batch(), so everything it writes updates the page once,
  // after it's done. A failure is reported rather than thrown, including a promise the handler returns that
  // rejects later (`async submit()`).
  static handle(node: ScriptBody | ScriptNode, args: readonly unknown[], environment: Environment, context: string) {
    const { handler }: DirectiveDefinition = DIRECTIVE_DEFINITIONS.on;

    safely(context, () => {
      if(!handler)
        return undefined;

      // `submit` or `() => open()` names the handler: it's called with everything the event gave.
      if(node.type != "body" && handler.calls.includes(node.type))
        return Evaluator.invoke(node, environment, () => args);

      // Anything else is a statement, with the first thing the event gave in scope as `$event`.
      return Evaluator.exec(node, environment.extend(new Map([[handler.event, args[0]]])));
    });
  }

  // Calls what `callee` evaluates to with the values `produce` gives. Event handlers use this, with the
  // event as the only value; see apply() for the rules.
  static invoke(callee: ScriptNode, environment: Environment, produce: () => readonly unknown[]): unknown {
    const value = Evaluator.apply(callee, environment, produce);

    return value === Evaluator.skipped ? undefined : value;
  }

  // A call, as in JavaScript: the callee first, then the arguments (so a skipped chain evaluates none of
  // them). A member callee (`form.reset()`) is called on its object. `f?.()` skips the call when f is
  // null or undefined.
  private static apply(callee: ScriptNode, environment: Environment, produce: () => readonly unknown[], optional = false): unknown {
    let self: unknown = undefined;
    let target: unknown;

    if(callee.type == "member") {
      self = Evaluator.link(callee.object, environment);

      if(self === Evaluator.skipped || (callee.optional && self == null))
        return Evaluator.skipped;

      target = Evaluator.property(self, callee, environment);
    } else
      target = Evaluator.link(callee, environment);

    if(target === Evaluator.skipped || (optional && target == null))
      return Evaluator.skipped;

    if(typeof target != "function")
      throw new TypeError(`${callee.source.trim()} isn't a function (at ${callee.start}).`);

    return Reflect.apply(target, self, produce());
  }

  // The values of a list that may spread (R16), for an array literal and a call's or `new`'s arguments: a
  // spread adds every item its value gives when iterated.
  private static list(items: readonly (ScriptNode | ScriptSpread)[], environment: Environment): unknown[] {
    return items.flatMap(item => item.type == "spread"
      ? spreadItems(Evaluator.exec(item.argument, environment), item.argument)
      : [Evaluator.exec(item, environment)]);
  }

  // The names m-for's aliases give a row (R7): each alias, a name or a pattern (R16), takes from its value.
  // A default is evaluated with the names before it in scope.
  static locals(aliases: readonly ScriptPattern[], values: readonly unknown[], environment: Environment): Map<string, unknown> {
    const locals = new Map<string, unknown>();
    const scope = environment.extend(locals);

    aliases.forEach((alias, index) => Evaluator.destructure(alias, values[index], scope, (name, value) => locals.set(name.name, value)));

    return locals;
  }

  // A function written in a template becomes a real one, closing over the environment it was written
  // in. Each call gets its own names: its parameters (patterns with defaults, and a rest, R16), and a
  // function expression's own name so it can call itself. A default is evaluated, only when it's needed,
  // with the parameters before it in scope. An arrow function's expression body gives its value; a block
  // gives what it returns. A function that isn't an arrow also gets `this`, what it was called on (R17),
  // under the name `this`, which no name in a template can be; an arrow function reads it from around it.
  private static closure(definition: ScriptArrowFunction | ScriptFunction, environment: Environment) {
    const { body, parameters, rest } = definition;
    const name = definition.type == "function" ? definition.name : null;

    const call = (self: unknown, values: readonly unknown[], callee: unknown): unknown => {
      const locals = new Map<string, unknown>();
      const scope = environment.extend(locals);
      const bind = (identifier: ScriptIdentifier, value: unknown) => locals.set(identifier.name, value);

      if(definition.type == "function")
        locals.set("this", self);

      if(name)
        locals.set(name.name, callee);

      parameters.forEach((parameter, index) => Evaluator.destructure(parameter, values[index], scope, bind));

      if(rest)
        Evaluator.destructure(rest, values.slice(parameters.length), scope, bind);

      return Evaluator.exec(body, scope);
    };

    if(definition.type == "arrowFunction")
      return (...values: unknown[]) => call(undefined, values, null);

    const run = function(this: unknown, ...values: unknown[]): unknown {
      return call(this, values, run);
    };

    return run;
  }

  // Takes what a pattern binds from `value` (R16), handing each name and its value to `bind`, in order. A
  // default is used when what it would take is undefined, and only then evaluated. An array pattern takes
  // what iterating the value gives; an object pattern reads properties, and its rest gets a copy of the
  // own enumerable ones it didn't name. As in JavaScript, null and undefined can't be destructured.
  private static destructure(target: ScriptPatternTarget, value: unknown, environment: Environment, bind: (name: ScriptIdentifier, value: unknown) => void) {
    switch(target.type) {
      case "identifier":
        bind(target, value);

        return;
      case "patternDefault":
        Evaluator.destructure(target.target, value === undefined ? Evaluator.exec(target.value, environment) : value, environment, bind);

        return;
      case "arrayPattern": {
        const items = spreadItems(value, target);

        target.elements.forEach((element, index) => {
          if(element)
            Evaluator.destructure(element, items[index], environment, bind);
        });

        if(target.rest)
          Evaluator.destructure(target.rest, items.slice(target.elements.length), environment, bind);

        return;
      }
      case "objectPattern": {
        if(value == null)
          throw new TypeError(`Can't destructure ${value} with ${target.source} (at ${target.start}).`);

        const named: PropertyKey[] = [];

        for(const property of target.properties) {
          const key = property.key.type == "identifier" ? property.key.name : property.key.value;

          named.push(key);
          Evaluator.destructure(property.value, Reflect.get(Object(value), key, value), environment, bind);
        }

        if(target.rest) {
          const others: Record<string, unknown> = {};

          spreadProperties(others, value);

          for(const key of named)
            Reflect.deleteProperty(others, key);

          bind(target.rest, others);
        }

        return;
      }
      default:
        unreachable(target);
    }
  }

  // Runs statements in order until one returns, and gives what it returned (null if none did). As in
  // JavaScript, the functions it declares (`function name() { … }` as a statement) are declared first, so
  // they can be called before they're written (R17).
  private static run(statements: readonly ScriptStatement[], environment: Environment): Completion {
    for(const statement of statements) {
      if(statement.type == "function" && statement.name)
        environment.declare(statement.name, Evaluator.closure(statement, environment), false);
    }

    for(const statement of statements) {
      // A declared function is there already.
      if(statement.type == "function" && statement.name)
        continue;

      const completion = Evaluator.execute(statement, environment);

      if(completion)
        return completion;
    }

    return null;
  }

  // What a loop does with how its body ended (R16, R17): goes on (normally, or a `continue` that's its own),
  // stops (a `break` that's its own), or hands it on (a `return`, or a `break` or `continue` naming a label
  // further out). A loop's own are those without a label, or naming one of `labels`, the labels it has.
  private static loopTurn(completion: Completion, labels: ReadonlySet<string>): "next" | "stop" | "out" {
    if(!completion)
      return "next";

    if(completion.type == "return")
      return "out";

    const own = completion.label == null || labels.has(completion.label);

    if(!own)
      return "out";

    return completion.type == "break" ? "stop" : "next";
  }

  // One statement. A block gets a scope of its own; a declaration adds names to the current one. Loops,
  // `try`, `throw`, `break` and `continue` came with R16; `switch`, labels (`labels` are the ones a loop
  // has, from the labeled statements it's directly inside) with R17.
  private static execute(statement: ScriptStatement, environment: Environment, labels: ReadonlySet<string> = new Set()): Completion {
    switch(statement.type) {
      case "break":
      case "continue":
        return {
          type: statement.type,
          label: statement.label?.name ?? null,
        };
      // A label's statement runs with it; a `break` naming it ends here.
      case "labeled": {
        const name = statement.label.name;
        const completion = Evaluator.execute(statement.body, environment, new Set([...labels, name]));

        return completion?.type == "break" && completion.label == name ? null : completion;
      }
      // From the first case whose test is `===` the value (or `default`, when none is) to the end, or a
      // `break` without a label. The cases share one scope, as in JavaScript.
      case "switch": {
        const value = Evaluator.exec(statement.discriminant, environment);
        const scope = environment.extend(new Map());
        const { cases } = statement;
        let index = cases.findIndex(entry => entry.test != null && Evaluator.exec(entry.test, scope) === value);

        if(index < 0)
          index = cases.findIndex(entry => entry.test == null);

        if(index < 0)
          return null;

        const completion = Evaluator.run(cases.slice(index).flatMap(entry => entry.statements), scope);

        return completion?.type == "break" && completion.label == null ? null : completion;
      }
      case "throw":
        throw Evaluator.exec(statement.argument, environment);
      case "try":
        return Evaluator.attemptBlock(statement, environment);
      case "while":
        while(Evaluator.exec(statement.test, environment)) {
          const completion = Evaluator.execute(statement.body, environment);
          const turn = Evaluator.loopTurn(completion, labels);

          if(turn == "stop")
            break;

          if(turn == "out")
            return completion;
        }

        return null;
      case "doWhile":
        do {
          const completion = Evaluator.execute(statement.body, environment);
          const turn = Evaluator.loopTurn(completion, labels);

          if(turn == "stop")
            break;

          if(turn == "out")
            return completion;
        } while(Evaluator.exec(statement.test, environment));

        return null;
      case "for": {
        // Each turn runs in a copy of the loop's names, so a function made in one turn keeps that turn's `let`.
        let scope = environment.extend(new Map());

        if(statement.init)
          Evaluator.execute(statement.init, scope);

        while(!statement.test || Evaluator.exec(statement.test, scope)) {
          const completion = Evaluator.execute(statement.body, scope);
          const turn = Evaluator.loopTurn(completion, labels);

          if(turn == "stop")
            break;

          if(turn == "out")
            return completion;

          scope = scope.fork();

          if(statement.update)
            Evaluator.exec(statement.update, scope);
        }

        return null;
      }
      case "forIn":
      case "forOf": {
        const value = Evaluator.exec(statement.right, environment);
        // `for…in` goes through the enumerable keys (none for null and undefined), `for…of` through what iterating gives.
        const items: Iterable<unknown> = statement.type == "forOf" ? iterableOf(value, statement.right) : enumerableKeys(value);

        for(const item of items) {
          const scope = environment.extend(new Map());

          Evaluator.destructure(statement.target, item, scope, (name, current) => scope.declare(name, current, statement.kind == "const"));

          const completion = Evaluator.execute(statement.body, scope);
          const turn = Evaluator.loopTurn(completion, labels);

          if(turn == "stop")
            break;

          if(turn == "out")
            return completion;
        }

        return null;
      }
      case "block":
        return Evaluator.run(statement.statements, environment.extend(new Map()));
      case "declaration":
        for(const { init, target } of statement.declarators) {
          const value = init ? Evaluator.exec(init, environment) : undefined;

          Evaluator.destructure(target, value, environment, (name, item) => environment.declare(name, item, statement.kind == "const"));
        }

        return null;
      case "if":
        if(Evaluator.exec(statement.test, environment))
          return Evaluator.execute(statement.consequent, environment);

        return statement.alternate ? Evaluator.execute(statement.alternate, environment) : null;
      case "return":
        return { type: "return", value: statement.argument ? Evaluator.exec(statement.argument, environment) : undefined };
      default:
        Evaluator.exec(statement, environment);

        return null;
    }
  }

  // `try` (R16): the block; if it throws, the catch, with the error under its name; then the finally, always.
  // As in JavaScript, a finally that ends with `return`, `break` or `continue` overrides how the rest
  // ended, an error on its way out included.
  private static attemptBlock(statement: ScriptTry, environment: Environment): Completion {
    let completion: Completion = null;

    try {
      completion = Evaluator.execute(statement.block, environment);
    } catch(error) {
      const { handler } = statement;

      if(!handler)
        throw error;

      const scope = environment.extend(new Map());

      if(handler.param)
        Evaluator.destructure(handler.param, error, scope, (name, value) => scope.declare(name, value, false));

      completion = Evaluator.execute(handler.body, scope);
    } finally {
      const ending = statement.finalizer ? Evaluator.execute(statement.finalizer, environment) : null;

      if(ending)
        return ending;
    }

    return completion;
  }

  // An object literal's key (R17): a name, a string, a number as text, or a computed key's value as a
  // property key, as for a computed member.
  private static objectKey(key: ScriptObjectKey, environment: Environment): PropertyKey {
    switch(key.type) {
      case "identifier":
        return key.name;
      case "string":
        return key.value;
      case "literal":
        return String(key.value);
      case "computedKey": {
        const value = Evaluator.exec(key.expression, environment);

        return typeof value == "symbol" ? value : String(value);
      }
      default:
        return unreachable(key);
    }
  }

  // A member's key: its name, or for `object[expression]`, the expression's value as a property key.
  private static key(node: ScriptMember, environment: Environment): PropertyKey {
    if(!node.computed)
      return node.property.name;

    const key = Evaluator.exec(node.property, environment);

    return typeof key == "symbol" ? key : String(key);
  }

  // Evaluates a node without ending an optional chain: a skipped chain comes back as `skipped`.
  private static link(node: ScriptBody | ScriptNode, environment: Environment): unknown {
    return Evaluator.evaluate(node.type, node, environment);
  }

  // `object.name` or `object[key]`, with JavaScript's error for null and undefined. Reading through a
  // reactive object tracks the key, since its proxy does the reading.
  private static property(object: unknown, member: ScriptMember, environment: Environment) {
    const key = Evaluator.key(member, environment);

    if(object == null)
      throw new TypeError(`Can't read "${String(key)}" of ${object} (at ${member.property.start}).`);

    return Reflect.get(Object(object), key, object);
  }

  // Same pattern as the parsers' dispatch: one shared TType proves the evaluator fits the node.
  private static evaluate<TType extends keyof ScriptNodeMap>(type: TType, node: ScriptNodeMap[TType], environment: Environment): unknown {
    return Evaluator.evaluators[type](node, environment);
  }
}
