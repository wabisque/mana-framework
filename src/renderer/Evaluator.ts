import { unreachable } from "#internal/core";
import type { DirectiveDefinition } from "#internal/directive";
import { DIRECTIVE_DEFINITIONS } from "#internal/directive";
import { evaluateBinary, evaluateUnary } from "#internal/evaluation";
import { batch, untrack } from "#internal/tracking";
import type {
  ScriptAssignmentTarget,
  ScriptBody,
  ScriptIdentifier,
  ScriptMember,
  ScriptNode,
  ScriptNodeMap,
  ScriptStatement,
} from "#parser";
import type { ScriptEvaluatorMap } from "#renderer";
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
      return node.elements.map(element => Evaluator.exec(element, environment));
    },
    arrowFunction(node, environment) {
      return Evaluator.closure(node.parameters, node.body, environment);
    },
    assignment(node, environment) {
      switch(node.operator) {
        case "=":
          return Evaluator.assign(node.target, environment, () => Evaluator.exec(node.value, environment));
        default:
          return unreachable(node.operator);
      }
    },
    binary(node, environment) {
      return evaluateBinary(node.operator, Evaluator.exec(node.left, environment), Evaluator.exec(node.right, environment));
    },
    // Statements run in order, in a scope of their own for their declarations, until one returns. A body
    // gives what it returns: an event handler's body or a function's.
    body(node, environment) {
      return Evaluator.run(node.statements, environment.extend(new Map()))?.value;
    },
    call(node, environment) {
      return Evaluator.apply(node.callee, environment, () => node.arguments.map(argument => Evaluator.exec(argument, environment)), node.optional);
    },
    // Only the branch that's taken is evaluated, so only its reads are tracked.
    conditional(node, environment) {
      return Evaluator.exec(node.test, environment)
        ? Evaluator.exec(node.consequent, environment)
        : Evaluator.exec(node.alternate, environment);
    },
    function(node, environment) {
      return Evaluator.closure(node.parameters, node.body, environment, node.name);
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
    object(node, environment) {
      const result: Record<string, unknown> = {};

      for(const property of node.properties) {
        const key = property.key.type == "identifier" ? property.key.name : property.key.value;

        result[key] = Evaluator.exec(property.value, environment);
      }

      return result;
    },
    string(node) {
      return node.value;
    },
    unary(node, environment) {
      return evaluateUnary(node.operator, Evaluator.exec(node.argument, environment));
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

  // `target = value`, for assignments and m-model. As in JavaScript, a member target's object is evaluated
  // before the value, which is why the value comes from a callback. Writing through a ref or a reactive
  // object triggers whatever read it.
  static assign(target: ScriptAssignmentTarget, environment: Environment, produce: () => unknown) {
    if(target.type == "identifier") {
      const value = produce();

      environment.assign(target, value);

      return value;
    }

    // The parser refuses `a?.b = c`, but m-model's value is only an expression.
    if(target.optional)
      throw new TypeError(`Can't assign to an optional chain, "${target.source}" (at ${target.start}).`);

    const object = Evaluator.exec(target.object, environment);
    const key = Evaluator.key(target, environment);
    const { start } = target.property;

    if(object == null)
      throw new TypeError(`Can't set "${String(key)}" of ${object} (at ${start}).`);

    const value = produce();

    if(!Reflect.set(Object(object), key, value))
      throw new TypeError(`Can't set "${String(key)}" (at ${start}).`);

    return value;
  }

  // Runs an m-on handler with what the event gave: a DOM event, or what a component emitted (C3). It runs
  // untracked (it isn't a binding), and inside batch(), so everything it writes updates the page once,
  // after it's done. A failure is reported rather than thrown, including a promise the handler returns that
  // rejects later (`async submit()`).
  static handle(node: ScriptBody | ScriptNode, args: readonly unknown[], environment: Environment, context: string) {
    const { handler }: DirectiveDefinition = DIRECTIVE_DEFINITIONS.on;

    Evaluator.safely(context, () => {
      if(!handler)
        return undefined;

      // `submit` or `() => open()` names the handler: it's called with everything the event gave.
      if(node.type != "body" && handler.calls.includes(node.type))
        return Evaluator.invoke(node, environment, () => args);

      // Anything else is a statement, with the first thing the event gave in scope as `$event`.
      return Evaluator.exec(node, environment.extend(new Map([[handler.event, args[0]]])));
    });
  }

  // Runs what an event does: untracked, in one batch, with a failure (or a promise that rejects later)
  // reported instead of thrown. handle() uses it, and so do listeners given as functions (`m-on="{ … }"`,
  // `onClick` in a spread).
  static safely(context: string, work: () => unknown) {
    try {
      const result = batch(() => untrack(work));

      if(result instanceof Promise)
        result.catch((error: unknown) => console.error(`[mana] ${context} failed:`, error));
    } catch(error) {
      console.error(`[mana] Couldn't run ${context}:`, error);
    }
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

  // A function written in a template becomes a real one, closing over the environment it was written
  // in. Each call gets its own names: its parameters, and a function expression's own name so it can
  // call itself. An arrow function's expression body gives its value; a block gives what it returns.
  private static closure(parameters: readonly ScriptIdentifier[], body: ScriptBody | ScriptNode, environment: Environment, name: ScriptIdentifier | null = null) {
    const run = (...values: unknown[]): unknown => {
      const locals = new Map<string, unknown>();

      if(name)
        locals.set(name.name, run);

      parameters.forEach((parameter, index) => locals.set(parameter.name, values[index]));

      return Evaluator.exec(body, environment.extend(locals));
    };

    return run;
  }

  // Runs statements in order until one returns, and gives what it returned (null if none did).
  private static run(statements: readonly ScriptStatement[], environment: Environment): { value: unknown } | null {
    for(const statement of statements) {
      const completion = Evaluator.execute(statement, environment);

      if(completion)
        return completion;
    }

    return null;
  }

  // One statement. A block gets a scope of its own; a declaration adds names to the current one.
  private static execute(statement: ScriptStatement, environment: Environment): { value: unknown } | null {
    switch(statement.type) {
      case "block":
        return Evaluator.run(statement.statements, environment.extend(new Map()));
      case "declaration":
        for(const { init, name } of statement.declarators)
          environment.declare(name, init ? Evaluator.exec(init, environment) : undefined, statement.kind == "const");

        return null;
      case "if":
        if(Evaluator.exec(statement.test, environment))
          return Evaluator.execute(statement.consequent, environment);

        return statement.alternate ? Evaluator.execute(statement.alternate, environment) : null;
      case "return":
        return { value: statement.argument ? Evaluator.exec(statement.argument, environment) : undefined };
      default:
        Evaluator.exec(statement, environment);

        return null;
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
