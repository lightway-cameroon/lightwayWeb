import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  LimitSource,
  PROVENANCE_STYLES,
  RELIABILITY_LABELS,
} from '../../models/speed-limit-provenance';

@Component({
  selector: 'app-provenance-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap"
      [class]="badgeClasses()"
      [title]="style().description"
    >
      @if (style().dashArray) {
        <span
          class="inline-block h-0 w-3 border-t-2 border-dashed"
          [style.border-color]="style().color"
          aria-hidden="true"
        ></span>
      } @else {
        <span
          class="inline-block size-2 rounded-full"
          [style.background-color]="style().color"
          aria-hidden="true"
        ></span>
      }
      <span>{{ style().label }}</span>
      @if (showReliability()) {
        <span class="opacity-75">· {{ reliabilityLabel() }}</span>
      }
    </span>
  `,
})
export class ProvenanceBadgeComponent {
  readonly source = input.required<LimitSource>();
  readonly showReliability = input(false);

  protected readonly style = computed(() => PROVENANCE_STYLES[this.source()]);
  protected readonly reliabilityLabel = computed(
    () => RELIABILITY_LABELS[this.style().reliability],
  );
  protected readonly badgeClasses = computed(() => {
    const s = this.style();
    return `${s.badgeBgClass} ${s.badgeTextClass} ${s.borderClass}`;
  });
}
