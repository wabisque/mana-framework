# Stores

A store holds state that several parts of the app share: who's signed in, the organisation being worked
on, a basket. It's written like a component's `setup()`: refs and reactive objects are its state, computed
values its getters, and functions its actions. Mana builds each store once, the first time it's used, and
every component that uses it gets the same one.

## Defining a store

`defineStore()` takes the store's name and its setup function, and returns the function that gives the
store, by convention `useSomething()`:

```ts src/stores/basket.ts
import { computed, defineStore, reactive } from "@mana-js/mana";

export interface Item {
  name: string;
  price: number;
  quantity: number;
}

export const useBasket = defineStore("basket", () => {
  const items = reactive<Item[]>([]);
  const total = computed(() => items.reduce((sum, item) => sum + item.price * item.quantity, 0));

  function add(name: string, price: number) {
    const item = items.find((existing) => existing.name == name);

    if(item)
      item.quantity++;
    else
      items.push({ name, price, quantity: 1 });
  }

  return {
    items,
    total,
    add,
  };
});
```

The app installs a store registry with `createStores()`. Stores belong to the app that uses them, so two
apps on a page don't share them:

```ts src/main.ts
import { createApp, createStores } from "@mana-js/mana";

import App from "./App.mana";

createApp(App)
  .use(createStores())
  .mount("#app");
```

## Using a store

Call `useBasket()` in a component's `setup()`. Refs and computed values read as their values (no
`.value`), and actions are called as they are:

```html src/Shop.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

import { useBasket } from "./stores/basket";

export default defineComponent({
  setup() {
    const basket = useBasket();

    return {
      basket,
      products: [{ name: "Tea", price: 3 }, { name: "Cake", price: 4 }],
    };
  },
});
</script>

<template>
  <button m-for="product in products" @click="basket.add(product.name, product.price)">{{ product.name }}</button>
</template>
```

```html src/Summary.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

import { useBasket } from "./stores/basket";

export default defineComponent({
  setup() {
    return { basket: useBasket() };
  },
});
</script>

<template>
  <p>{{ basket.items.length }} items, £{{ basket.total }}</p>
</template>
```

```html src/App.mana
<script lang="ts">
import { defineComponent } from "@mana-js/mana";

import Shop from "./Shop.mana";
import Summary from "./Summary.mana";

export default defineComponent({
  components: {
    Shop,
    Summary,
  },
});
</script>

<template>
  <Shop />
  <Summary />
</template>
```

<!-- test src/main.ts
await click("button:nth-of-type(1)");
await click("button:nth-of-type(1)");
await click("button:nth-of-type(2)");
assert.equal(text("p"), "2 items, £10");
-->

Both components got the same store, so adding in one shows in the other. `useBasket()` works wherever
`inject()` does: in `setup()`, in router guards and middleware, and in another store's setup. Called
anywhere else, it throws, since it can't tell which app's store you mean.

From outside, a ref in a store can be assigned (`basket.coupon = "SPRING"` sets it), and a reactive
object's insides can be changed. Computed values and actions can't be replaced. To keep changes to the
store's own actions, hand out a computed value or a `readonly()` view instead of the ref itself.

### Private state

A name starting with `_` is the store's own. It's still state (subscriptions and persistence see it),
but `useX()` doesn't show it, so only the store's actions can use it:

```ts src/stores/session.ts
import { computed, defineStore, ref } from "@mana-js/mana";

export const useSession = defineStore("session", () => {
  const _user = ref<string | null>(null);

  return {
    _user,
    user: computed(() => _user.value),
    signedIn: computed(() => _user.value != null),
    signIn: (name: string) => _user.value = name,
    signOut: () => _user.value = null,
  };
});
```

## Resetting and watching

Every store has a few members of its own, starting with `$`:

- **`$id`**: the name it was defined with.
- **`$reset()`**: runs its setup again, so its state starts afresh. Components using it follow.
- **`$subscribe(callback)`**: calls `callback` with the store's state after every change, however deep.
- **`$onAction(callback)`**: calls `callback` before each action, with its `name` and `args`, and
  `after()` and `onError()` to hear how it ended (an async action's once it settles).

```ts src/session-log.ts
import { createApp, createStores } from "@mana-js/mana";

import { useSession } from "./stores/session";

const app = createApp({ template: "" }).use(createStores());

app.runWithContext(() => {
  const session = useSession();

  session.$subscribe((state) => console.log(`user: ${state._user}`));
  session.$onAction(({ name, args, after }) => after(() => console.log(`${name}(${args.join(", ")}) done`)));

  session.signIn("Ama");
  session.$reset();
});
```

<!-- test src/session-log.ts
assert.deepEqual(logs, ["user: Ama", "signIn(Ama) done", "user: null"]);
-->

Both return a function that stops them, and stop by themselves with the component or store they were
called in. (`app.runWithContext()` runs code as if in the app's own setup, so `useSession()` works outside
a component.)

## Keeping state across reloads

`persist` saves a store's state in `localStorage` after every change, and puts it back when the store is
built:

```ts src/stores/preferences.ts
import { defineStore, ref } from "@mana-js/mana";

export const usePreferences = defineStore("preferences", () => {
  const theme = ref("light");
  const sidebar = ref(true);

  return {
    theme,
    sidebar,
  };
}, {
  persist: {
    storage: "local",
    pick: ["theme"],
  },
});
```

<!-- test
localStorage.setItem("mana:preferences", JSON.stringify({ theme: "dark" }));
const { createApp, createStores } = await import("@mana-js/mana");
const { usePreferences } = await load("src/stores/preferences.ts");
const app = createApp({ template: "" }).use(createStores());
app.runWithContext(() => {
  const preferences = usePreferences();
  assert.equal(preferences.theme, "dark");
  preferences.theme = "blue";
  preferences.sidebar = false;
});
assert.equal(localStorage.getItem("mana:preferences"), '{"theme":"blue"}');
-->

`persist: true` keeps all of it, in `localStorage`. The options:

- **`storage`**: `"local"` (the default), `"session"` for `sessionStorage`, or any object with `getItem()`
  and `setItem()`;
- **`key`**: where it's kept, `mana:` and the store's name by default;
- **`pick`**: which state to keep (all of it by default);
- **`serialize`** and **`deserialize`**: how it's written, JSON by default.

## In the console

While developing, `__MANA__.stores()` in the browser's console lists each app's stores with their state
and getters, and returns them. What it returns stays current, and setting a value on it sets the store,
so you can try things out from the console. See [Builds and tools](09-builds-and-tools.md#the-console-tools).
