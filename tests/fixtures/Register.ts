/*
 * The template of Ledger's views/Register.ts, for the framework's tests: a real page's
 * markup. A copy, so Mana's tests don't change when Ledger does.
 */
export default /* HTML */ `
<div class="auth">
  <AppLogo />

  <h1>Create your account</h1>

  <p class="lead" m-if="joining">To join {{ invitation.data.organization }} as {{ roleText }}, as {{ invitation.data.invitedBy }} invited you.</p>
  <div class="alert" role="alert" m-else-if="invite && (invitation.error || invitation.data?.expired)">
    {{ invitation.data?.expired ? "This invitation has expired." : "This invitation isn't valid any more." }}
    You can still create an account with an organization of your own.
  </div>

  <form novalidate :class="{ 'is-submitting': submitting }" :aria-busy="submitting" @submit.prevent="submit">
    <TextField id="register-name" name="name" label="Full name" autocomplete="name" :error="errors.name" m-model="form.name" />

    <div class="field" m-if="joining">
      <span class="label">Email</span>
      <p class="fixed-value">{{ form.email }}</p>
      <p class="error" m-if="errors.email">{{ errors.email }}</p>
    </div>
    <TextField id="register-email" name="email" label="Email" type="email" autocomplete="email" placeholder="name@company.com" :error="errors.email" m-model="form.email" m-else />

    <TextField id="register-organization" name="organization" label="Organization name" autocomplete="organization" :error="errors.organization" m-model="form.organization" m-if="!joining" />

    <div class="field" m-if="!joining">
      <label for="register-currency">Currency</label>
      <select id="register-currency" name="currency" aria-describedby="register-currency-hint register-currency-error" :aria-invalid="!!errors.currency" m-model="form.currency">
        <option m-for="option in CURRENCY_OPTIONS" :value="option.code">{{ option.label }}</option>
      </select>
      <p class="hint" id="register-currency-hint">Every amount in Ledger is shown in this currency. It can't change once you've recorded a transaction.</p>
      <p class="error" id="register-currency-error" m-if="errors.currency">{{ errors.currency }}</p>
    </div>

    <TextField id="register-password" name="password" label="Password" type="password" autocomplete="new-password" hint="At least 8 characters." :error="errors.password" m-model="form.password" />

    <TextField id="register-confirm" name="confirm" label="Confirm password" type="password" autocomplete="new-password" :error="errors.confirm" m-model="form.confirm" />

    <div class="field">
      <label class="check">
        <input type="checkbox" name="terms" aria-describedby="register-terms-error" :aria-invalid="!!errors.terms" m-model="form.terms">
        <span>
          I agree to the
          <RouterLink to="/terms" target="_blank">Terms of Service</RouterLink>
          and the
          <RouterLink to="/privacy" target="_blank">Privacy Policy</RouterLink>
        </span>
      </label>
      <p class="error" id="register-terms-error" m-if="errors.terms">{{ errors.terms }}</p>
    </div>

    <div class="submit">
      <Button type="submit" :label="submitting ? 'Creating account…' : 'Create account'" :disabled="submitting" />
    </div>
  </form>

  <p class="switch">
    Already have an account?
    <RouterLink to="/login">Sign in</RouterLink>
  </p>
</div>
`;
