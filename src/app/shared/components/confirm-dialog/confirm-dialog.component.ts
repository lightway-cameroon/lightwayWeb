import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { HlmButton } from '@spartan-ng/helm/button';

@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmButton],
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4"
        role="dialog"
        aria-modal="true"
        [attr.aria-labelledby]="'confirm-dialog-title'"
        (click)="onCancel()"
      >
        <div
          class="bg-background text-foreground w-full max-w-md space-y-4 rounded-xl border p-6 shadow-xl"
          (click)="$event.stopPropagation()"
        >
          <div class="space-y-1.5">
            <h2 id="confirm-dialog-title" class="text-lg font-semibold leading-tight">
              {{ title() }}
            </h2>
            <p class="text-sm text-muted-foreground">{{ description() }}</p>
          </div>

          <ng-content />

          <div class="flex justify-end gap-2.5 pt-2">
            <button
              hlmBtn
              type="button"
              variant="outline"
              [disabled]="busy()"
              (click)="onCancel()"
            >
              {{ cancelLabel() }}
            </button>
            <button
              hlmBtn
              type="button"
              [variant]="destructive() ? 'destructive' : 'default'"
              [disabled]="busy()"
              (click)="confirmed.emit()"
            >
              {{ busy() ? 'Envoi en cours…' : confirmLabel() }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  readonly open = input(false);
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly confirmLabel = input('Confirmer');
  readonly cancelLabel = input('Annuler');
  readonly destructive = input(false);
  readonly busy = input(false);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  protected onCancel(): void {
    if (!this.busy()) {
      this.cancelled.emit();
    }
  }
}
