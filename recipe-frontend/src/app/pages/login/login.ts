import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { AuthShell } from '../../components/auth-shell/auth-shell';
import { apiErrorMessage } from '../../services/api-error';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, AuthShell],
  templateUrl: './login.html',
  styleUrl: '../auth-form.css',
})
export class Login {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  private toast = inject(ToastService);

  form = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  submitting = signal(false);
  error = signal<string | null>(null);
  /** Show/hide toggle for the password field (display only). */
  showPassword = signal(false);

  // True when a field should show Bootstrap's is-invalid style.
  invalid(name: 'username' | 'password'): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { username, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.error.set(null);

    this.authService
      .login({ username: username.trim(), password })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: response => {
          this.toast.success(`Welcome back, ${response.username}!`);
          this.router.navigateByUrl(this.returnUrl());
        },
        error: err => {
          this.error.set(apiErrorMessage(err));
          this.form.controls.password.reset();
        },
      });
  }

  // Only follow returnUrl if it is a path inside this app,
  // never an outside address such as "//evil.example" or "https://...".
  private returnUrl(): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl');
    return url && url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/login')
      ? url
      : '/recipes';
  }
}
