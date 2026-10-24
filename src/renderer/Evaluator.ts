import { unreachable } from "#internal/core";
import { evaluateBinary } from "#internal/evaluation";
import type { ScriptAssignmentTarget, ScriptBody, ScriptIdentifier, ScriptNode, ScriptNodeMap } from "#parser";
import type { ScriptEvaluatorMap } from "#renderer";
import type Environment from "#renderer/Environment";

// Works out a script tree's value by walking it against an environment (R10). No `new Function`, so a
// strict Content-Security-Policy is fine. It isn't a sandbox, though: templates are trusted code.
export default class Evaluator {
  private static readonly evaluators: ScriptEvaluatorMap = {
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
    // Statements run in order. There's no `return` yet, so a body gives nothing.
    body(node, environment) {
      for(const statement of node.statements)
        Evaluator.exec(statement, environment);

      return undefined;
    },
    call(node, environment) {
      return Evaluator.invoke(node.callee, node.arguments.map(argument => Evaluator.exec(argument, environment)), environment);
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
    // Reading through a reactive object tracks the key, since its proxy does the reading.
    member(node, environment) {
      return Evaluator.property(Evaluator.exec(node.object, environment), node.property);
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
      const argument = Evaluator.exec(node.argument, environment);

      switch(node.operator) {
        case "!":
          return !argument;
        default:
          return unreachable(node.operator);
      }
    },
  };

  static exec(node: ScriptBody | ScriptNode, environment: Environment): unknown {
    return Evaluator.evaluate(node.type, node, environment);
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

    const object = Evaluator.exec(target.object, environment);
    const { name, start } = target.property;

    if(object == null)
      throw new TypeError(`Can't set "${name}" of ${object} (at ${start}).`);

    const value = produce();

    if(!Reflect.set(Object(object), name, value))
      throw new TypeError(`Can't set "${name}" (at ${start}).`);

    return value;
  }

  // Calls what `callee` evaluates to with `values`. A member callee (`form.reset()`) is called on its
  // object, as in JavaScript. Event handlers use this too, with the event as the only value.
  static invoke(callee: ScriptNode, values: readonly unknown[], environment: Environment): unknown {
    const self = callee.type == "member"
      ? Evaluator.exec(callee.object, environment)
      : undefined;
    const target = callee.type == "member"
      ? Evaluator.property(self, callee.property)
      : Evaluator.exec(callee, environment);

    if(typeof target != "function")
      throw new TypeError(`${callee.source.trim()} isn't a function (at ${callee.start}).`);

    return Reflect.apply(target, self, values);
  }

  // A function written in a template becomes a real one, closing over the environment it was written
  // in. Each call gets its own names: its parameters, and a function expression's own name so it can
  // call itself. An arrow function's expression body gives its value; a block gives nothing yet.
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

  // `object.name`, with JavaScript's error for null and undefined.
  private static property(object: unknown, property: ScriptIdentifier) {
    const { name, start } = property;

    if(object == null)
      throw new TypeError(`Can't read "${name}" of ${object} (at ${start}).`);

    return Reflect.get(Object(object), name, object);
  }

  // Same pattern as the parsers' dispatch: one shared TType proves the evaluator fits the node.
  private static evaluate<TType extends keyof ScriptNodeMap>(type: TType, node: ScriptNodeMap[TType], environment: Environment): unknown {
    return Evaluator.evaluators[type](node, environment);
  }
}
