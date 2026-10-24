import type { ComponentRegistry } from "#internal/component";
import type {
  ScriptBody,
  ScriptNode,
  ScriptNodeMap,
  TemplateBindDirective,
  TemplateNode,
  TemplateNodeMap,
  TemplateOnDirective,
  TemplateParameter,
  TemplateStartTag,
} from "#parser";
import type Entity from "#renderer/Entity";
import type Environment from "#renderer/Environment";

export { default as CommentEntity } from "#renderer/CommentEntity";
export { default as ComponentEntity } from "#renderer/ComponentEntity";
export { default as ConditionalEntity } from "#renderer/ConditionalEntity";
export { default as ElementEntity } from "#renderer/ElementEntity";
export { default as Entity } from "#renderer/Entity";
export { default as Environment } from "#renderer/Environment";
export { default as Evaluator } from "#renderer/Evaluator";
export { default as InterpolationEntity } from "#renderer/InterpolationEntity";
export { default as Renderer } from "#renderer/Renderer";
export { default as TextEntity } from "#renderer/TextEntity";

export type EntityBuilder<TNode extends TemplateNode = TemplateNode> = (node: TNode, scope: RenderScope, inherited: readonly InheritedParameters[]) => Entity;

// What a component passes on to its root (C10): the parameters on its tag that aren't props, with the
// scope they're evaluated in. A root that's a component passes them on again, so a chain of roots
// builds a list, closest first; a later group wins over an earlier one.
export interface InheritedParameters {
  parameters: readonly TemplateParameter[];
  scope: RenderScope;
}

// A listener on a component's tag for an event the component emits (C3), with the scope it was written in.
// `.once` marks it to run only for the first emit.
export interface ComponentListener {
  event: string;
  directive: TemplateOnDirective;
  scope: RenderScope;
  once: boolean;
}

// One source of an element's attribute: what a tag wrote, or a binding with the scope it's evaluated in.
export type AttributeSource = { kind: "written"; value: string } | { kind: "bound"; directive: TemplateBindDirective; scope: RenderScope };

export type EntityBuilderMap = { [TKey in keyof TemplateNodeMap]: EntityBuilder<TemplateNodeMap[TKey]> };

// What a template is built against. Each component instance makes one for its own template;
// an element's children share the scope of the template they're written in.
export interface RenderScope {
  components: ComponentRegistry;   // the owning component's local components
  environment: Environment;        // where the template's expressions look up names: setup()'s bindings
  globals: ComponentRegistry;      // the app-wide ones
}

// Works out one script node's value.
export type ScriptEvaluator<TNode extends ScriptBody | ScriptNode = ScriptBody | ScriptNode> = (node: TNode, environment: Environment) => unknown;

// One evaluator per script node type, each receiving exactly its own node.
export type ScriptEvaluatorMap = { [TKey in keyof ScriptNodeMap]: ScriptEvaluator<ScriptNodeMap[TKey]> };

// What a component instance is handed: the tag it was used at, or, for the root, which has no tag,
// just the template read from its mount target. So the tag's fields are optional here.
export interface ComponentUsage extends Partial<TagUsage> {
  startTag?: Pick<TemplateStartTag, "tagName">;
  template?: string;
}

// What a component tag carried where it was used. Kept for props (C2), slots (C9) and
// attribute fallthrough (C10); nothing reads it yet.
export interface TagUsage {
  parameters: readonly TemplateParameter[];
  children: readonly TemplateNode[];
}
