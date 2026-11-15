/*
 * The template of Ledger's views/SignIn.ts as it was with an alert for the
 * server's error, for the framework's tests: a real page's markup. A copy, so
 * Mana's tests don't change when Ledger does.
 */
export default /* HTML */ `
<div class="auth">
  <AppLogo />

  <h1>Sign in to Ledger</h1>

  <div class="alert" role="alert" m-if="serverError">{{ serverError }}</div>

  <form novalidate :class="{ 'is-submitting': submitting }" :aria-busy="submitting" @submit.prevent="submit">
    <TextField id="login-email" name="email" label="Email" type="email" autocomplete="email" placeholder="name@company.com" :error="errors.email" m-model="email" />

    <TextField id="login-password" name="password" label="Password" type="password" autocomplete="current-password" :error="errors.password" m-model="password">
      <template #action>
        <RouterLink to="/forgot-password" class="link">Forgot password?</RouterLink>
      </template>
    </TextField>

    <div class="submit">
      <Button type="submit" :label="submitting ? 'Signing in…' : 'Sign in'" :disabled="submitting" />
    </div>
  </form>

  <p class="switch">
    No account yet?
    <RouterLink to="/register">Create account</RouterLink>
  </p>
</div>
`;
