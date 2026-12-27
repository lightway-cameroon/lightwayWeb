import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertTriangle,
  lucideCheckCircle2,
  lucideDownload,
  lucideFileSpreadsheet,
  lucideUploadCloud,
} from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { formatLocalDateTime } from '../../../../shared/models/speed-limit-provenance';
import { ImportSpeedLimitsResult } from '../../models/road.models';
import {
  SAMPLE_CSV_TEMPLATE,
  SAMPLE_GEOJSON_TEMPLATE,
  detectImportFormat,
} from '../../utils/import-parser.util';

@Component({
  selector: 'app-speed-limit-import',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon, HlmButton, HlmTableImports],
  providers: [
    provideIcons({
      lucideAlertTriangle,
      lucideCheckCircle2,
      lucideDownload,
      lucideFileSpreadsheet,
      lucideUploadCloud,
    }),
  ],
  template: `
    <div class="space-y-5">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold">Import de limites de vitesse</h2>
          <p class="text-xs text-muted-foreground">
            Importez un fichier GeoJSON ou CSV pour créer ou mettre à jour des limites
            administrateur par lot. Un rapport d’erreurs ligne par ligne est affiché à la fin de
            l’envoi.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            hlmBtn
            type="button"
            variant="outline"
            size="sm"
            class="gap-1.5 text-xs"
            (click)="downloadTemplate('csv')"
          >
            <ng-icon name="lucideDownload" class="size-3.5" />
            <span>Modèle CSV</span>
          </button>
          <button
            hlmBtn
            type="button"
            variant="outline"
            size="sm"
            class="gap-1.5 text-xs"
            (click)="downloadTemplate('geojson')"
          >
            <ng-icon name="lucideDownload" class="size-3.5" />
            <span>Modèle GeoJSON</span>
          </button>
        </div>
      </div>

      <!-- Zone de dépôt de fichier -->
      <div
        class="flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors"
        [class]="dragging() ? 'border-primary bg-primary/5' : 'border-border bg-card'"
        (dragover)="onDragOver($event)"
        (dragleave)="dragging.set(false)"
        (drop)="onDrop($event)"
      >
        <div class="mb-3 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <ng-icon name="lucideUploadCloud" class="size-6" />
        </div>
        <p class="text-sm font-medium text-foreground">
          Déposez un fichier <code>.csv</code> ou <code>.geojson</code> ici
        </p>
        <p class="mt-1 text-xs text-muted-foreground">
          Colonnes / propriétés attendues : <code>segmentId</code> ou <code>osmWayId</code>,
          <code>limitKmh</code> (10–150), <code>reason</code>.
        </p>

        <input
          #fileInput
          type="file"
          class="hidden"
          accept=".csv,.geojson,.json,text/csv,application/geo+json,application/json"
          (change)="onFilePicked($event)"
        />
        <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            hlmBtn
            type="button"
            variant="outline"
            size="sm"
            [disabled]="uploading()"
            (click)="fileInput.click()"
          >
            Choisir un fichier
          </button>

          @if (selectedFile(); as file) {
            <button
              hlmBtn
              type="button"
              size="sm"
              class="gap-1.5"
              [disabled]="uploading()"
              (click)="submitFile()"
            >
              <ng-icon name="lucideUploadCloud" class="size-4" />
              <span>{{ uploading() ? 'Import en cours…' : 'Lancer l’import' }}</span>
            </button>
          }
        </div>

        @if (selectedFile(); as file) {
          <div class="mt-3 inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs">
            <ng-icon name="lucideFileSpreadsheet" class="size-3.5 text-muted-foreground" />
            <span class="font-medium">{{ file.name }}</span>
            <span class="text-muted-foreground">({{ formatSize(file.size) }})</span>
          </div>
        }

        @if (fileError()) {
          <p class="mt-3 text-xs font-medium text-destructive" role="alert">{{ fileError() }}</p>
        }
      </div>

      <!-- Barre de progression -->
      @if (uploading() || progress() > 0) {
        <div class="space-y-1.5 rounded-xl border bg-card p-4">
          <div class="flex items-center justify-between text-xs font-medium">
            <span>{{ uploading() ? 'Envoi et validation des lignes…' : 'Traitement terminé' }}</span>
            <span>{{ progress() }} %</span>
          </div>
          <div class="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              class="h-full bg-primary transition-all duration-200"
              [style.width.%]="progress()"
            ></div>
          </div>
        </div>
      }

      <!-- Rapport d'import -->
      @if (result(); as report) {
        <div class="space-y-4 rounded-xl border bg-card p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              @if (report.rejected === 0) {
                <ng-icon name="lucideCheckCircle2" class="size-5 text-green-600" />
              } @else {
                <ng-icon name="lucideAlertTriangle" class="size-5 text-amber-600" />
              }
              <div>
                <h3 class="text-sm font-semibold">Rapport d’import — {{ report.fileName }}</h3>
                <p class="text-xs text-muted-foreground">
                  Format {{ report.format }} · Traité le {{ formatDate(report.processedAt) }}
                </p>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="rounded-lg border bg-muted/30 p-3">
              <p class="text-xs text-muted-foreground">Lignes analysées</p>
              <p class="mt-0.5 text-2xl font-bold">{{ report.total }}</p>
            </div>
            <div class="rounded-lg border border-green-500/30 bg-green-500/5 p-3">
              <p class="text-xs text-green-700 dark:text-green-400">Limites appliquées</p>
              <p class="mt-0.5 text-2xl font-bold text-green-700 dark:text-green-400">
                {{ report.applied }}
              </p>
            </div>
            <div class="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
              <p class="text-xs text-destructive">Lignes rejetées</p>
              <p class="mt-0.5 text-2xl font-bold text-destructive">{{ report.rejected }}</p>
            </div>
          </div>

          @if (report.errors.length > 0) {
            <div class="space-y-2">
              <h4 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Erreurs ligne par ligne
              </h4>
              <div class="overflow-hidden rounded-lg border">
                <div hlmTableContainer>
                  <table hlmTable>
                    <thead hlmTHead>
                      <tr hlmTr>
                        <th hlmTh class="w-20">Ligne</th>
                        <th hlmTh class="w-44">Identifiant</th>
                        <th hlmTh>Erreur détectée</th>
                      </tr>
                    </thead>
                    <tbody hlmTBody>
                      @for (err of report.errors; track err.line + '-' + err.identifier) {
                        <tr hlmTr>
                          <td hlmTd class="font-mono text-xs">{{ err.line }}</td>
                          <td hlmTd class="font-mono text-xs">{{ err.identifier }}</td>
                          <td hlmTd class="text-sm text-destructive">{{ err.message }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class SpeedLimitImportComponent {
  readonly uploading = input(false);
  readonly progress = input(0);
  readonly result = input<ImportSpeedLimitsResult | null>(null);

  readonly importRequested = output<File>();

  protected readonly dragging = signal(false);
  protected readonly selectedFile = signal<File | null>(null);
  protected readonly fileError = signal<string | null>(null);

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.selectFile(file);
    }
  }

  protected onFilePicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.selectFile(file);
    }
    input.value = '';
  }

  protected submitFile(): void {
    const file = this.selectedFile();
    if (!file || this.uploading()) return;
    this.importRequested.emit(file);
  }

  protected downloadTemplate(kind: 'csv' | 'geojson'): void {
    const isCsv = kind === 'csv';
    const content = isCsv ? SAMPLE_CSV_TEMPLATE : SAMPLE_GEOJSON_TEMPLATE;
    const mime = isCsv ? 'text/csv;charset=utf-8' : 'application/geo+json;charset=utf-8';
    const fileName = isCsv ? 'modele-limites-vitesse.csv' : 'modele-limites-vitesse.geojson';

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  protected formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  }

  protected formatDate(isoUtc: string): string {
    return formatLocalDateTime(isoUtc);
  }

  private selectFile(file: File): void {
    const format = detectImportFormat(file.name);
    if (!format) {
      this.selectedFile.set(null);
      this.fileError.set('Format non supporté. Sélectionnez un fichier .csv ou .geojson.');
      return;
    }
    this.fileError.set(null);
    this.selectedFile.set(file);
  }
}
