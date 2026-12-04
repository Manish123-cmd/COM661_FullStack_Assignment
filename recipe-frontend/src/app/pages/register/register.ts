import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../services/auth.service';
import { apiErrorMessage } from '../../services/api-error';
import { AuthShell } from '../../components/auth-shell/auth-shell';

export const MIN_PASSWORD_LENGTH = 8;

// The backend trims the username, so a value of only spaces counts as empty.
const notBlank: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  typeof control.value === 'string' && control.value.trim() === '' && control.value !== ''
    ? { blank: true }
    : null;

// Form-level validator: password and confirmPassword must be identical.
const passwordsMatch: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const password = group.get('password')?.value;
  const confirm = group.get('confirmPassword')?.value;
  return password && confirm && password !== confirm ? { passwordsMismatch: true } : null;
};

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, AuthShell],
  templateUrl: './register.html',
  styleUrl: '../auth-form.css',
})
export class Register {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);

  readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  form = this.fb.nonNullable.group(
    {
      username: ['', [Validators.required, notBlank]],
      password: ['', [Validators.required, Validators.minLength(MIN_PASSWORD_LENGTH)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  submitting = signal(false);
  error = signal<string | null>(null);
  // Username of the account just created, shown in the success alert.
  registered = signal<string | null>(null);
  /** Show/hide toggles for the password fields (display only). */
  showPassword = signal(false);
  showConfirm = signal(false);

  // True when a field should show Bootstrap's is-invalid style.
  invalid(name: 'username' | 'password' | 'confirmPassword'): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  // The mismatch error lives on the form, but is shown under confirmPassword.
  mismatch(): boolean {
    return this.form.hasError('passwordsMismatch') && this.form.controls.confirmPassword.touched;
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { username, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.error.set(null);
    this.registered.set(null);

    this.authService
      .register({ username: username.trim(), password })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: response => {
          this.registered.set(response.username);
          this.form.reset();
        },
        error: err => this.error.set(apiErrorMessage(err)),
      });
  }
}
