import { unreachable } from "#internal/core";
import { evaluateBinary } from "#internal/evaluation";
import type { ScriptBody, ScriptNode, ScriptNodeMap } from "#parser";
import type { ScriptEvaluatorMap } from "#renderer";
import type Environment from "#renderer/Environment";

// Works out a script tree's value by walking it against an environment (R10). No `new Function`, so a
// strict Content-Security-Policy is fine. It isn't a sandbox, though: templates are trusted code.
export default class Evaluator {
  private static readonly evaluators: ScriptEvaluatorMap = {
    arrow_function(node) {
      throw Evaluator.later("Arrow functions", node);
    },
    assignment(node) {
      throw Evaluator.later("Assignments", node);
    },
    binary(node, environment) {
      return evaluateBinary(node.operator, Evaluator.exec(node.left, environment), Evaluator.exec(node.right, environment));
    },
    body(node) {
      throw Evaluator.later("Statements", node);
    },
    call(node) {
      throw Evaluator.later("Calls", node);
    },
    // Only the branch that's taken is evaluated, so only its reads are tracked.
    conditional(node, environment) {
      return Evaluator.exec(node.test, environment)
        ? Evaluator.exec(node.consequent, environment)
        : Evaluator.exec(node.alternate, environment);
    },
    function(node) {
      throw Evaluator.later("Functions", node);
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
      const object = Evaluator.exec(node.object, environment);
      const { name, start } = node.property;

      if(object == null)
        throw new TypeError(`Can't read "${name}" of ${object} (at ${start}).`);

      return Reflect.get(Object(object), name, object);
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

  // Same pattern as the parsers' dispatch: one shared TType proves the evaluator fits the node.
  private static evaluate<TType extends keyof ScriptNodeMap>(type: TType, node: ScriptNodeMap[TType], environment: Environment): unknown {
    return Evaluator.evaluators[type](node, environment);
  }

  private static later(what: string, node: ScriptBody | ScriptNode) {
    return new Error(`${what} are evaluated once events need them (R5); found at ${node.start}.`);
  }
}
