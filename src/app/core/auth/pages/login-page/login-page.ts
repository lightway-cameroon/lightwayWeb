import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgOptimizedImage } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideActivity,
  lucideAlertCircle,
  lucideArrowBigUp,
  lucideEye,
  lucideEyeOff,
  lucideLoaderCircle,
  lucideLock,
  lucideLogIn,
  lucideMail,
  lucideMoon,
  lucideShieldCheck,
  lucideSun,
  lucideTriangleAlert,
} from '@ng-icons/lucide';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmButton } from '@spartan-ng/helm/button';
import { AuthService } from '../../auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, NgOptimizedImage, NgIcon, HlmInput, HlmButton],
  viewProviders: [
    provideIcons({
      lucideActivity,
      lucideAlertCircle,
      lucideArrowBigUp,
      lucideEye,
      lucideEyeOff,
      lucideLoaderCircle,
      lucideLock,
      lucideLogIn,
      lucideMail,
      lucideMoon,
      lucideShieldCheck,
      lucideSun,
      lucideTriangleAlert,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login-page.html',
})
export class LoginPage {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);

  protected readonly year = new Date().getFullYear();
  protected readonly greeting = this.computeGreeting();

  protected readonly isDark = signal(document.documentElement.classList.contains('dark'));
  protected readonly showPassword = signal(false);
  protected readonly capsLock = signal(false);

  // Signaux gérés par AuthService (login, session, redirection)
  protected readonly loading = this.authService.loading;
  protected readonly errorMessage = this.authService.errorMessage;

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    remember: [true],
  });

  protected hasError(controlName: 'email' | 'password', errorCode?: string): boolean {
    const control = this.form.controls[controlName];
    if (!control.invalid || !(control.dirty || control.touched)) {
      return false;
    }
    return errorCode ? control.hasError(errorCode) : true;
  }

  protected togglePassword(): void {
    this.showPassword.update((v) => !v);
  }

  protected toggleTheme(): void {
    const next = !this.isDark();
    this.isDark.set(next);
    document.documentElement.classList.toggle('dark', next);
  }

  protected onPasswordKey(event: KeyboardEvent): void {
    if (typeof event.getModifierState === 'function') {
      this.capsLock.set(event.getModifierState('CapsLock'));
    }
  }

  protected onSubmit(): void {
    if (this.loading()) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password, remember } = this.form.getRawValue();
    this.authService.login({ email: email.trim(), password }, remember);
  }

  private computeGreeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'Bonjour';
    if (hour < 18) return 'Bon après-midi';
    return 'Bonsoir';
  }
}
