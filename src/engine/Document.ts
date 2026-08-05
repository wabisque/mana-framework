import { Getter } from '#!';
import type { EntityOptions } from '#engine';
import Chain from '#engine/Chain';
import Entity from '#engine/Entity';
import type Environment from '#engine/Environment';
import type Shell from '#engine/Shell';
import { extractCode } from '#internal/code';
import { generateEnvironmentScopeArgs } from '#internal/document';
import { Effect } from '#reactivity';
import type { ParseDirectiveParameter, ParseNode, ParseParameter } from '#rendering';

export default abstract class Document extends Entity {
  protected _anchor: Comment | null;
  protected readonly _children: ParseNode[];
  protected readonly _environment: Environment;
  protected readonly _parameters: ParseParameter[];
  protected readonly _persistent: boolean;

  private readonly _chain: Chain | null;
  private _effect: Effect | null;
  private readonly _placeholder: string;
  private readonly _shells: Shell[];

  get active() {
    return !!this._shells.length && this._shells.every(shell => shell.activated);
  }

  get mounted() {
    return !!this._shells.length || !!this._anchor?.parentNode;
  }

  constructor(options: EntityOptions) {
    super(options);

    this._chain = options.chain ?? null;
    this._children = options.children;
    this._environment = options.environment;
    this._parameters = options.parameters;
    this._persistent = options.persistent ?? false;
    this._shells = [];
    this._anchor = null;
    this._effect = null;

    const flow = this._parameters.find(parameter => parameter.type == 'DIRECTIVE' && parameter.definition.control == 'FLOW') as ParseDirectiveParameter | undefined;

    if (flow) {
      if (!this._chain)
        throw new Error('No control chain.');

      this._placeholder = `[m-${flow.name}]`;

      switch (flow.name) {
        case 'if':
          this._chain.hook(this, this._environment.getter(flow.value!.value));
          break;
        case 'else-if':
          this._chain.latch(this, this._environment.getter(flow.value!.value));
          break;
        case 'else':
          this._chain.seal(this);
          break;
      }
    }

    this._placeholder ??= '[---]';
  }

  activate(): void {
    if (this.active || !this.mounted)
      return;

    this._create();
    this._anchor!.remove();
  }

  deactivate(): void {
    if (!this.active)
      return;

    this._destroy();
  }

  override mount(): void {
    super.mount();

    this._anchor = document.createComment(this._placeholder);

    this._loop();

    if (this._target instanceof Comment)
      this._target.before(this._anchor);
    else
      this._target.appendChild(this._anchor);

    if (this._chain)
      this._chain.shackle();
    else
      this.activate();
  }

  override unmount(): void {
    super.unmount();
    this.deactivate();

    if (this._target instanceof Comment)
      this._anchor!.replaceWith(this._target);
    else
      this._anchor!.remove();

    this._chain?.shatter();

    this._anchor = null;
    this._effect = null;

    this._shells.splice(0, this._shells.length);
  }

  protected abstract _generate(environment: Environment): Shell;

  private _create(): void {
    if (this._effect)
      this._effect.activate();
    else if (!this._shells.length || !this._persistent) {
      if (!this._persistent)
        this._destroy();

      this._shells.push(this._generate(this._environment));
    }

    for (const shell of this._shells)
      shell.activate();
  }

  private _destroy(): void {
    this._effect?.deactivate();

    for (const shell of this._shells)
      shell.deactivate();

    if (!this._persistent)
      this._shells.splice(0, this._shells.length);
  }

  private _loop(): void {
    const loop = this._parameters.find(parameter => parameter.type == 'DIRECTIVE' && parameter.definition.control == 'LOOP') as ParseDirectiveParameter | undefined;

    if (loop) {
      const variableCode = extractCode(loop.value!.trim, 0, /^in|of(?=[^A-Za-z\d_$])/);
      const iterableCode = extractCode(loop.value!.trim, variableCode.end + (variableCode.cap?.length ?? 0));
      const code = variableCode.value
        .trim()
        .replace(/^\(?/g, '([')
        .replace(/\)?$/g, '])');
      const iterableGetter = this._environment.getter(iterableCode.value);

      this._effect = new Effect(() => {
        const shells: Shell[] = [];
        const iterable = iterableGetter();

        if (!(iterable instanceof Array || iterable instanceof Map || iterable instanceof Set)) {
          if (iterable == null)
            return;

          throw new Error(`Cannot loop over ${typeof iterable}.`);
        }

        const keys = iterable instanceof Map ? iterable.keys()
          : (iterable instanceof Set ? iterable.values() : Object.keys(iterable));

        for (const key of keys) {
          const keyGetter = () => key;
          const valueGetter = () => iterable instanceof Map ? iterable.get(key)
            : (iterable instanceof Set ? key : iterable[key]);
          const shell = this._generate(this._environment.extend({
            data: {
              code,
              args: generateEnvironmentScopeArgs([valueGetter, keyGetter]),
            },
          }));

          shells.push(this._shells.find(other => other.key == shell.key) ?? shell);
        }

        if (this.active) {
          for (const shell of this._shells) {
            if (!shells.includes(shell))
              shell.deactivate();
          }

          for (const shell of shells)
            shell.activate();
        }

        this._shells.splice(0, this._shells.length, ...shells);
      }, true);
    }
  }
}
