import type { ParentEnvironment } from '#engine';
import type { ComponentData, ComponentDefinition, EntityOptions } from '#entity';
import Chain from '#entity/Chain';
import Document from '#entity/Document';
import List from '#entity/List';
import { normaliseComponentData } from '#internal/document';
import { Lexer, Parser, Renderer } from '#rendering';

export default class Component<const TData extends ComponentData> extends Document {
  private readonly _biome: ParentEnvironment;
  private readonly _definition: ComponentDefinition<TData>;
  private readonly _root: Document | Chain | List;

  constructor(definition: ComponentDefinition<TData>, options: Pick<EntityOptions, 'environment' | 'parseParameters' | 'target'>) {
    super(options);

    this._definition = {
      ...definition,
      template: (() => {
        try {
          return definition.template
            ? (document.querySelector(definition.template!)?.innerHTML ?? definition.template)
            : '';
        } catch { }

        return definition.template ?? '';
      })(),
    };
    this._biome = this._environment.propagate({
      dataBuilder: () => normaliseComponentData(this._definition.setup()),
      localContext: {
        components: this._definition.components,
        directives: this._definition.directives,
      },
    });

    {
      const tokens = new Lexer(this._definition.template!, this._biome).execute();
      const nodes = new Parser(tokens).execute();
      const options: Pick<EntityOptions, 'environment' | 'target'> = { environment: this._biome, target: this._target };

      if (nodes.length == 1 && (nodes[0].type == 'COMPONENT' || nodes[0].type == 'ELEMENT'))
        this._root = new Renderer(nodes, options).execute()[0] as Document;

      this._root ??= new Renderer(
        [
          {
            type: 'FRAGMENT',
            parameters: [],
            children: nodes,
            source: [],
            start: 0,
            end: 0,
          },
        ],
        options,
      ).execute()[0] as Document;
    }
  }

  activate(): void {
    if (!this.isMounted)
      throw new Error('Cannot activate unmounted component.');

    if (this.isActive)
      return;

    this._isActive = true;

    this._root!.activate();
  }

  deactivate(): void {
    if (!this.isMounted)
      throw new Error('Cannot deactivate unmounted component.');

    if (!this.isActive)
      return;

    this._root!.deactivate();

    this._isActive = false;
  }

  mount(): void {
    if (this.isMounted)
      throw new Error('Cannot mount already mounted component.');

    this._isMounted = true;

    this._root.mount();
  }

  unmount(): void {
    if (!this.isMounted)
      throw new Error('Cannot unmount already unmounted component.');

    this.deactivate();
    this._root.unmount();
    this._biome.reset();

    this._isMounted = false;
  }
}
