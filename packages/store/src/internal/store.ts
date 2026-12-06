import { inject, injectionKey } from "@mana-js/runtime/internal/injection";
import type {
  Store,
  StoreBindings,
  StoreOptions,
  StoreSetup,
} from "#store";
import { StoreRegistry } from "#store";

// What app.use(createStores()) provides, for every store's useX().
export const STORES = injectionKey<StoreRegistry>("stores");

// The app's store registry, to install with app.use() (C6).
export function createStores() {
  return new StoreRegistry();
}

// Defines a store: a name, and a setup written like a component's (refs and reactive objects for state,
// computed values for getters, functions for actions), returning what the store offers. It gives back the
// store's useX(), which works where inject() does (setup(), navigation guards, another store's setup) and
// hands out the app's instance, built the first time. `options` can make it persist its state.
export function defineStore<TBindings extends StoreBindings>(id: string, setup: StoreSetup<TBindings>, options: StoreOptions<TBindings> = {}) {
  function useStore(): Store<TBindings>;
  function useStore(): object {
    const registry = inject(STORES, null);

    if(!registry)
      throw new Error(`[mana] The "${id}" store needs app.use(createStores()), and must be used in setup(), a navigation guard or another store.`);

    return registry.use(id, setup, options);
  }

  return useStore;
}
