import type { ComponentBindings, ComponentProps } from "#!";
import type { ComponentRegistry } from "#internal/component";
import type { Scope } from "#reactivity";
import type {
  ScriptBody,
  ScriptIdentifier,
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

export { default as ArtefactEntity } from "#renderer/ArtefactEntity";
export { default as CommentEntity } from "#renderer/CommentEntity";
export { default as ComponentEntity } from "#renderer/ComponentEntity";
export { default as ConditionalEntity } from "#renderer/ConditionalEntity";
export { default as DynamicEntity } from "#renderer/DynamicEntity";
export { default as ElementEntity } from "#renderer/ElementEntity";
export { default as Entity } from "#renderer/Entity";
export { default as Environment } from "#renderer/Environment";
export { default as Evaluator } from "#renderer/Evaluator";
export { default as InterpolationEntity } from "#renderer/InterpolationEntity";
export { default as ListEntity } from "#renderer/ListEntity";
export { default as Renderer } from "#renderer/Renderer";
export { default as SlotEntity } from "#renderer/SlotEntity";
export { default as TagEntity } from "#renderer/TagEntity";
export { default as TeleportEntity } from "#renderer/TeleportEntity";
export { default as TemplateEntity } from "#renderer/TemplateEntity";
export { default as TextEntity } from "#renderer/TextEntity";

export type EntityBuilder<TNode extends TemplateNode = TemplateNode> = (node: TNode, scope: RenderScope, inherited: readonly InheritedParameters[]) => Entity;

// What a component passes on to its root (C10): the parameters on its tag that aren't props, with the
// scope they're evaluated in. A root that's a component passes them on again, so a chain of roots
// builds a list, closest first; a later group wins over an earlier one.
export interface InheritedParameters {
  parameters: readonly TemplateParameter[];
  scope: RenderScope;
  omit?: ReadonlySet<string>;      // keys a spread (`m-bind="object"`) loses on the way: the component's props
}

// A listener on a component's tag for an event the component emits (C3), with the scope it was written in.
// `.once` marks it to run only for the first emit.
export interface ComponentListener {
  event: string;
  dynamic: ScriptNode | null;      // `@[event]`: the expression that names the event, worked out at each emit
  directive: TemplateOnDirective;
  scope: RenderScope;
  once: boolean;
}

// One source of an element's attribute: what a tag wrote, or a binding with the scope it's evaluated in.
export type AttributeSource = { kind: "written"; value: string } | { kind: "bound"; directive: TemplateBindDirective; scope: RenderScope };

export type EntityBuilderMap = { [TKey in keyof TemplateNodeMap]: EntityBuilder<TemplateNodeMap[TKey]> };

// An environment's names besides setup()'s bindings: the component's props, local names (`$emit`, a
// function's parameters), and the environment an inner one looks names up in next.
export interface EnvironmentOptions {
  locals?: Map<string, unknown>;
  parent?: Environment | null;
  props?: ComponentProps;
}

// One m-for row (R7): its key, the alias values it was built with, the scope that owns what it created,
// and its entity (its tag, built once for the row).
export interface ForRow {
  key: unknown;
  values: readonly unknown[];
  scope: Scope;
  entity: Entity;
}

// What the console tools show for a component (`__MANA__`): live views of its props and setup() state
// (refs unwrapped; writing a key writes the instance), the bindings themselves, and the components
// inside it.
export interface ComponentSnapshot {
  name: string;
  props: Record<string, unknown>;
  state: Record<string, unknown>;
  bindings: ComponentBindings;
  children: ComponentSnapshot[];
}

// How a component instance is created: the tag it was used at (or, for the root, the template read from
// its mount target), and what an outer component passes on to it as its root (C10).
export interface ComponentEntityOptions {
  inherited?: readonly InheritedParameters[];
  usage?: ComponentUsage | null;
}

// What a template is built against. Each component instance makes one for its own template;
// an element's children share the scope of the template they're written in.
export interface RenderScope {
  components: ComponentRegistry;   // the owning component's local components
  environment: Environment;        // where the template's expressions look up names: setup()'s bindings
  globals: ComponentRegistry;      // the app-wide ones
  slots: SlotMap;                  // the content the owning component's tag gave it, by slot name (C9)
  svg?: boolean;                   // whether this part of the template is inside an <svg> (R13)
}

// The content a component's tag gives each of its slots (C9), by slot name ("default" for what isn't in a
// `<Template #name>`): its nodes, the scope it was written in, and the name its slot props go by.
export type SlotMap = ReadonlyMap<string, SlotContent>;

export interface SlotContent {
  nodes: readonly TemplateNode[];
  scope: RenderScope;
  props: ScriptIdentifier | null;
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
