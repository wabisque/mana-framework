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
} from "@mana-js/parser";
import type { Computed, Scope } from "@mana-js/reactivity";
import type { Component, ComponentBindings, ComponentProps } from "#core";
import type { ComponentRegistry } from "#internal/component";
import type Entity from "#renderer/Entity";
import type Environment from "#renderer/Environment";
import type KeepAliveCache from "#renderer/KeepAliveCache";
import type TemplateRefs from "#renderer/TemplateRefs";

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
export { default as KeepAliveCache } from "#renderer/KeepAliveCache";
export { default as KeepAliveEntity } from "#renderer/KeepAliveEntity";
export { default as KeyedEntity } from "#renderer/KeyedEntity";
export { default as ListEntity } from "#renderer/ListEntity";
export { default as Renderer } from "#renderer/Renderer";
export { default as SlotEntity } from "#renderer/SlotEntity";
export { default as TagEntity } from "#renderer/TagEntity";
export { default as TeleportEntity } from "#renderer/TeleportEntity";
export { default as TemplateEntity } from "#renderer/TemplateEntity";
export { default as TemplateRefs } from "#renderer/TemplateRefs";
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
// How a statement ended: normally (null), or by `return`, `break` or `continue` (R16 added the last two),
// which the statements around it pass on until a loop or a function body takes it.
// How a statement ended, when not normally: a `return` with its value, or a `break` or `continue` with the
// label it names, if any (R17).
export type Completion = { type: "break"; label: string | null }
  | { type: "continue"; label: string | null }
  | { type: "return"; value: unknown }
  | null;

// Names an environment reads through a computed map (R16): m-for's pattern aliases, taken afresh from the
// row's value whenever what they read changes.
export interface DerivedLocals {
  names: ReadonlySet<string>;
  values: Computed<ReadonlyMap<string, unknown>>;
}

export interface EnvironmentOptions {
  derived?: DerivedLocals | null;
  locals?: Map<string, unknown>;
  parent?: Environment | null;
  props?: ComponentProps;
}

// How an entity is taken out (N5). `detached`: an element around it has left the page already, taking
// this entity's nodes with it, so it needn't remove them one by one. It still stops its effects,
// listeners and hooks.
export interface UnmountOptions {
  detached?: boolean;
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

// What a `<Component :is>` is built with besides its node and scope: what its component passes on (C10),
// and the cache of the <KeepAlive> it's directly inside (C14).
export interface DynamicEntityOptions {
  cache?: KeepAliveCache | null;
  inherited?: readonly InheritedParameters[];
}

// A page a <KeepAlive> has put away: its entities, out of the document, and the scope that keeps their
// state and effects alive.
export interface KeepAliveKeptView {
  children: Entity[];
  view: Scope;
}

// What a component inside a kept page asks of the `<Component :is>` that keeps it: whether the page is
// showing, so a component built while it is hears onActivated() after its onMounted().
export interface KeepAliveKeptTree {
  readonly active: boolean;
}

// Which components a <KeepAlive> keeps — those `include` accepts (all without one) and `exclude` doesn't —
// and how many at most (the one showing included).
export interface KeepAliveRules {
  include: ((component: Component) => boolean) | null;
  exclude: ((component: Component) => boolean) | null;
  max: number;
}

// What a template is built against. Each component instance makes one for its own template;
// an element's children share the scope of the template they're written in.
export interface RenderScope {
  components: ComponentRegistry;   // the owning component's local components
  environment: Environment;        // where the template's expressions look up names: setup()'s bindings
  globals: ComponentRegistry;      // the app-wide ones
  loop?: boolean;                  // whether this is inside an m-for row: a ref here holds a list (C17)
  marks?: readonly string[];       // the attributes each element here gets: its component's mark (F3)
  rootMarks?: readonly string[];   // and, at the template's root only, the marks of the component whose tag it's at
  refs?: TemplateRefs;             // what `ref="name"` fills: the owning component's template refs (C17)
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
