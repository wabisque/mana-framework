import type { Application, ApplicationPlugin } from "@mana-js/runtime";
import { registerStores } from "@mana-js/runtime/internal/debug";
import { DEVELOPMENT } from "@mana-js/shared/mode";
import { STORES } from "#internal/store";
import type {
  Store,
  StoreBindings,
  StoreOptions,
  StoreSetup,
} from "#store";
import StoreInstance from "#store/StoreInstance";

// An app's stores (C6), made by createStores() and installed with app.use(). Each store is built the first
// time something in the app asks for it, and the same instance is handed out after that. A registry
// belongs to one app; another app needs its own.
export default class StoreRegistry implements ApplicationPlugin {
  private app: Application | null;
  private readonly instances: Map<string, { instance: StoreInstance; setup: StoreSetup<StoreBindings> }>;

  constructor() {
    this.app = null;
    this.instances = new Map();
  }

  install(app: Application) {
    if(this.app) {
      if(DEVELOPMENT)
        console.warn("[mana] These stores already belong to an app; each app needs its own createStores().");

      return;
    }

    this.app = app;
    app.provide(STORES, this);

    if(DEVELOPMENT)
      registerStores(this, app);
  }

  // The stores the app has built so far, in the order it built them.
  get built() {
    return [...this.instances.values()].map(({ instance }) => instance);
  }

  // The app's instance of a store, built the first time. Two different stores can't share a name.
  use<TBindings extends StoreBindings>(id: string, setup: StoreSetup<TBindings>, options?: StoreOptions<TBindings>): Store<TBindings>;
  use(id: string, setup: StoreSetup<StoreBindings>, options: StoreOptions<StoreBindings> = {}): object {
    if(!this.app)
      throw new Error(`The "${id}" store was asked for before its registry was installed.`);

    const existing = this.instances.get(id);

    if(existing && existing.setup != setup)
      throw new Error(`Two different stores are named "${id}"; store names must be unique.`);

    if(existing)
      return existing.instance.view;

    const instance = new StoreInstance(id, setup, this.app, options);

    this.instances.set(id, { instance, setup });

    return instance.view;
  }
}
