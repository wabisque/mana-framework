import type { Computed, Scope, Signal, WritableComputed } from "@mana-js/reactivity";
import type Application from "#core/Application";
import type { Entity } from "#renderer";

export { default as Application } from "#core/Application";

// What app.use() takes: something that sets itself up on an app, such as the router, which provides itself
// and registers <router-view> and <router-link>.
export interface ApplicationPlugin {
  install(app: Application): void;
}

// An app's stores as the console tools see them (C6): those built so far, each giving its console view.
// The store registry is one. The tools know no more of it than this, so they don't depend on the stores
// (M1).
export interface InspectableStores {
  readonly built: Iterable<{ inspect(): StoreSnapshot }>;
}

// What the console tools show of a store (`__MANA__.stores()`): its state, private bindings included, and
// its getters, as views that follow the store. Setting a ref's key in `state` sets the ref.
export interface StoreSnapshot {
  id: string;
  state: Record<string, unknown>;
  getters: Readonly<Record<string, unknown>>;
}

// Everything that only exists while the app is mounted, kept together so one check covers all of it.
export interface ApplicationMount {
  entity: Entity;
  entrails: Element[];
  target: HTMLElement;
}

export interface Component {
  // Components this template uses, by the name its tags refer to: `{ TextField }` serves both
  // `<TextField>` and `<text-field>`. Looked up before the app-wide ones.
  components?: Readonly<Record<string, Component>>;
  // What the console tools call the component (`__MANA__.tree()`); the tag it's used at is the fallback.
  name?: string;
  // The events the component emits (C3), by camelCase name. A listener on its tag for one of these is
  // called by emit() instead of passing on to its root as a DOM listener (C10).
  emits?: readonly string[];
  // The props a parent may pass, by camelCase name (C2): `<TextField placeholder-text="…">` passes
  // `placeholderText`. Anything else on the tag waits for attribute fallthrough (C10).
  props?: ComponentPropDefinitionMap;
  // Whether the parameters on the component's tag that aren't props pass on to its root (C10). On by default.
  inheritAttrs?: boolean;
  // The attribute marking the elements its template makes, for its scoped styles (F3), as the compiler
  // gives it: `data-m-1a2b3c4d`. A child component's root elements get it too.
  mark?: string;
  // Runs once per instance, with its props and context, and returns what the template can use (R1).
  // Written as a method so a component from defineComponent(), whose setup() takes its own props and
  // events types, still fits.
  setup?(props: ComponentProps, context: SetupContext): ComponentBindings;
  template?: string;
}

// What defineComponent() hands back: a component whose setup() is typed with the props it declares, and
// whose emit() only takes the events it declares.
export interface DefinedComponent<
  TProps extends ComponentPropDefinitionMap,
  TEvents extends readonly string[],
  TBindings extends ComponentBindings = ComponentBindings,
  TComponents extends Readonly<Record<string, Component>> = Readonly<Record<string, Component>>,
> extends Omit<Component, "components" | "emits" | "props" | "setup"> {
  // Its components, by the names its tags use, each kept as it's written, for a template's checks (F17).
  components?: TComponents;
  emits?: TEvents;
  props?: TProps;
  // What it returns is kept as it's written, so a template's checks know each binding's type (F17).
  setup?(props: PropsOf<TProps>, context: SetupContext<TEvents[number]>): TBindings;
}

// What setup() gets besides its props. The template has them too, as `$attrs`, `$emit` and `$slots`.
export interface SetupContext<TEvent extends string = string> {
  // What the component's tag passes on (C10): attributes, bindings and listeners (as `onClick` functions)
  // that aren't props or declared events, kept current. `m-bind="$attrs"` puts them on an element, for a
  // component that sets `inheritAttrs: false`.
  attrs: Readonly<Record<string, unknown>>;
  // Calls the listeners the parent put on the component's tag for the event (`@close="…"`) with `args`.
  emit(event: TEvent, ...args: unknown[]): void;
  // Chooses what a ref on the component's tag sees (C17): these, instead of everything setup() returns.
  expose(bindings: Readonly<Record<string, unknown>>): void;
  // Which slots the component's tag gave content for (C9): `slots.action` is true when it did.
  slots: ComponentSlots;
}

export type ComponentSlots = Readonly<Record<string, boolean>>;

export type ComponentPropDefinitionMap = Readonly<Record<string, ComponentPropDefinition>>;

// One declared prop. Problems with what's passed are warnings, as in Vue, not errors.
export interface ComponentPropDefinition {
  // What the value may be: String, Number, Boolean, Array, Object, Function, Date, any class, or several.
  type?: PropType | readonly PropType[];
  required?: boolean;
  // Used when the prop isn't passed, or is undefined. A function gives the default instead, so each
  // instance gets its own object or array, unless the prop's type is Function.
  default?: unknown;
  // A two-way prop (C4): m-model on the tag links it to the parent's value, and the component may write it,
  // from setup() or its template. Without m-model, it keeps a value of its own. PropsOf types it writable.
  model?: boolean;
  // Checks the value beyond its type (C12). A type guard — `(value: unknown): value is Series[]` — also
  // gives the prop its type, without a cast. A value it turns down warns, and is passed anyway.
  validator?: (value: unknown) => boolean;
  // For an array (C12): checks each item, and a type guard for one item types the prop as a read-only array
  // of them — `items: isSeries` gives `readonly Series[]`. Anything but an array, or an item it turns down,
  // warns, and the value is passed anyway.
  items?: (value: unknown) => boolean;
}

// An instance's props: read-only, and reactive, so reading one inside an effect tracks it.
export type ComponentProps = Readonly<Record<string, unknown>>;

// The props a declaration describes, as setup() receives them. A prop is always set when it's required,
// has a default, or is a Boolean (absent means false); otherwise it may be undefined.
// PropsOf<{ label: { type: StringConstructor; required: true }; error: { type: StringConstructor } }>
// is { readonly label: string; readonly error?: string | undefined }. Props declared with `model: true`
// aren't read-only.
export type PropsOf<TDefinitions extends ComponentPropDefinitionMap> = Readonly<PropsShape<TDefinitions, Exclude<keyof TDefinitions, ModelProp<TDefinitions>>>>
  & PropsShape<TDefinitions, ModelProp<TDefinitions>>;

// The props among `TKeys`: set ones as they are, the rest optional. `-readonly`, because a declaration
// read with defineComponent()'s `const` is read-only throughout; PropsOf decides what's read-only.
type PropsShape<TDefinitions extends ComponentPropDefinitionMap, TKeys extends keyof TDefinitions> =
  { -readonly [TKey in TKeys as IsPropSet<TDefinitions[TKey]> extends true ? TKey : never]: PropValue<TDefinitions[TKey]> }
  & { -readonly [TKey in TKeys as IsPropSet<TDefinitions[TKey]> extends true ? never : TKey]?: PropValue<TDefinitions[TKey]> | undefined };

// The props declared with `model: true`.
type ModelProp<TDefinitions extends ComponentPropDefinitionMap> = {
  [TKey in keyof TDefinitions]: TDefinitions[TKey] extends { model: true } ? TKey : never
}[keyof TDefinitions];

// A declared prop's value: what its validator's type guard says (C12); a read-only array of what its items'
// guard says; otherwise its type's value, a union for several types, unknown for none.
export type PropValue<TDefinition> = TDefinition extends { validator: (value: unknown) => value is infer IValue }
  ? IValue
  : TDefinition extends { items: (value: unknown) => value is infer IItem }
    ? readonly IItem[]
    : TDefinition extends { type: infer IType }
      ? IType extends readonly (infer IItem)[] ? PropTypeValue<IItem> : PropTypeValue<IType>
      : unknown;

// The value a prop type stands for: the primitives by name, plain arrays and objects loosely, and any
// other class by its instances (`Date` is a Date).
export type PropTypeValue<TType> = TType extends StringConstructor ? string
  : TType extends NumberConstructor ? number
  : TType extends BooleanConstructor ? boolean
  : TType extends BigIntConstructor ? bigint
  : TType extends SymbolConstructor ? symbol
  : TType extends FunctionConstructor ? (...args: unknown[]) => unknown
  : TType extends ArrayConstructor ? unknown[]
  : TType extends ObjectConstructor ? Record<string, unknown>
  : TType extends abstract new (...args: never[]) => infer IInstance ? IInstance
  : unknown;

type IsPropSet<TDefinition> = TDefinition extends { required: true } | { default: unknown } ? true : HasBooleanType<TDefinition>;

type HasBooleanType<TDefinition> = TDefinition extends { type: infer IType }
  ? IType extends readonly (infer IItem)[]
    ? BooleanConstructor extends IItem ? true : false
    : IType extends BooleanConstructor ? true : false
  : false;

// A type a prop may be checked against: a class (String and Number included), or Symbol and BigInt,
// which can't be constructed with `new`.
export type PropType = (abstract new (...args: never[]) => unknown) | BigIntConstructor | SymbolConstructor;

// What setup() hands its template: refs, reactive objects, functions and plain values, by name.
export type ComponentBindings = Readonly<Record<string, unknown>>;

// A key for provide() and inject(), made by injectionKey(). `T` is the type of what's provided under it.
// `values` holds what each providing scope gave it; it's the key's own storage, not for use elsewhere.
export interface InjectionKey<T> {
  readonly description: string;
  readonly values: WeakMap<Scope, T>;
}

// What provide() and inject() can take by name rather than by key, for TypeScript: an app adds to it,
// `declare module "@mana-js/mana" { interface ManaInjections { theme: Ref<Theme> } }`, and a name it doesn't
// list isn't accepted. JavaScript passes any name (C20).
export interface ManaInjections {}

// A name ManaInjections lists.
export type InjectionName = keyof ManaInjections & string;

/* ---------- What templates are checked against (F17) ---------- */

// The app's own components by name, for checking templates: an app adds to it what it registers with
// app.component(), `declare module "@mana-js/mana" { interface ManaComponents { Card: typeof Card } }`, as
// the router adds RouterLink and RouterView. A tag that's neither imported, nor in `components`, nor here is
// an error.
export interface ManaComponents {}

// The props a parent passes, as a definition declares them: those it marks `required` must be passed, the
// rest may be.
export type InputPropsOf<TDefinitions extends ComponentPropDefinitionMap> =
  { [TKey in keyof TDefinitions as TDefinitions[TKey] extends { required: true } ? TKey : never]: PropValue<TDefinitions[TKey]> }
  & { [TKey in keyof TDefinitions as TDefinitions[TKey] extends { required: true } ? never : TKey]?: PropValue<TDefinitions[TKey]> | undefined };

// What `mana-tsc` sees of a `<script setup>` component besides its definition: its props as a parent passes
// them, and its events' arguments, by type.
export interface ComponentTypes {
  readonly props: object;
  readonly events: object;
}

// The props a component takes from a parent: by its types, or as its definition declares them.
export type ComponentInputProps<TComponent> = TComponent extends { readonly __mana: { readonly props: infer IProps } }
  ? IProps
  : TComponent extends { readonly props?: infer IDefinitions }
    ? IDefinitions extends ComponentPropDefinitionMap ? InputPropsOf<IDefinitions> : object
    : object;

// What a listener for `TEvent` on a component's tag is called with: an event it declares, with its arguments
// when they're typed (`any` when only their names are, as nothing says what they carry); otherwise the DOM
// event of that name, since the listener passes on to its root (C10).
export type ComponentEventArgs<TComponent, TEvent extends string> = TEvent extends ComponentEventNames<TComponent>
  ? TComponent extends { readonly __mana: { readonly events: infer IEvents } }
    ? TEvent extends keyof IEvents ? IEvents[TEvent] extends readonly unknown[] ? IEvents[TEvent] : any[] : any[]
    : any[]
  : [event: ElementEventOf<TEvent>];

type ComponentEventNames<TComponent> = TComponent extends { readonly emits?: infer INames }
  ? INames extends readonly (infer IName)[] ? IName & string : never
  : never;

// The DOM event an element gives a listener for `TEvent`. On a tag TypeScript knows, its element is the
// event's `currentTarget`, and its `target` too where nothing inside it can be (an <input>, <select> or
// <textarea>), so `$event.target.value` needs no cast there.
export type ElementEventOf<TEvent extends string, TTag extends string = string> =
  (TEvent extends keyof HTMLElementEventMap ? HTMLElementEventMap[TEvent] : Event) & ElementTargets<TTag>;

type ElementTargets<TTag extends string> = TTag extends keyof HTMLElementTagNameMap
  ? { readonly currentTarget: HTMLElementTagNameMap[TTag] } & (TTag extends "input" | "select" | "textarea" ? { readonly target: HTMLElementTagNameMap[TTag] } : unknown)
  : unknown;

// A binding as a template reads it: a ref or a computed value unwrapped.
export type TemplateValue<TBinding> = TBinding extends Signal<infer IValue> ? IValue : TBinding extends Computed<infer IValue> ? IValue : TBinding;

type IsAssignable<TBinding> = TBinding extends Signal<unknown> ? true : TBinding extends WritableComputed<unknown> ? true : false;

// What a template's expressions can use: setup()'s bindings, refs unwrapped and, as at runtime, assignable
// only when they're refs; the props it doesn't shadow, writable only when they're models; and `$attrs`,
// `$emit` and `$slots`.
export type TemplateContext<TBindings, TProps, TContext extends { emit: unknown }> =
  { -readonly [TKey in keyof TBindings as IsAssignable<TBindings[TKey]> extends true ? TKey : never]: TemplateValue<TBindings[TKey]> }
  & { readonly [TKey in keyof TBindings as IsAssignable<TBindings[TKey]> extends true ? never : TKey]: TemplateValue<TBindings[TKey]> }
  & Omit<TProps, keyof TBindings>
  & {
    readonly $attrs: Readonly<Record<string, unknown>>;
    readonly $emit: TContext["emit"];
    readonly $slots: ComponentSlots;
  };

// A component's template context, from its definition: its setup()'s bindings (none when it has no setup()) and
// its props.
export type ComponentTemplateContext<TComponent> = "setup" extends keyof TComponent
  ? TComponent extends { setup?(props: infer IProps, context: infer IContext): infer IBindings }
    ? TemplateContext<string extends keyof IBindings ? object : IBindings, IProps, IContext extends { emit: unknown } ? IContext : SetupContext>
    : TemplateContext<object, object, SetupContext>
  : TComponent extends { readonly props?: infer IDefinitions }
    ? TemplateContext<object, IDefinitions extends ComponentPropDefinitionMap ? PropsOf<IDefinitions> : object, SetupContext>
    : TemplateContext<object, object, SetupContext>;
