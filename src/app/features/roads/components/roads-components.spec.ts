import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi, beforeEach, describe, expect, it, afterEach } from 'vitest';
import { RoadSegmentSheetComponent } from './road-segment-sheet/road-segment-sheet.component';
import { UnreliableSegmentsTableComponent } from './unreliable-segments-table/unreliable-segments-table.component';
import { DefaultLimitsTableComponent } from './default-limits-table/default-limits-table.component';
import { SpeedLimitImportComponent } from './speed-limit-import/speed-limit-import.component';
import { RoadsMapPanelComponent } from './roads-map-panel/roads-map-panel.component';
import { MockRoadsStore } from '../services/mock-roads.store';
import { RoadSegment, SetSpeedLimitInput, DisableSpeedLimitInput, UpdateDefaultLimitInput } from '../models/road.models';
import { SAMPLE_CSV_TEMPLATE } from '../utils/import-parser.util';

describe('RoadSegmentSheetComponent (AD-3 & AD-4)', () => {
  let fixture: ComponentFixture<RoadSegmentSheetComponent>;
  let store: MockRoadsStore;

  beforeEach(async () => {
    store = new MockRoadsStore();
    await TestBed.configureTestingModule({
      imports: [RoadSegmentSheetComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(RoadSegmentSheetComponent);
  });

  it('displays empty state when no segment is selected', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucun tronçon sélectionné');
  });

  it('displays all AD-3 details for an ADMIN segment including OSM read-only notice', () => {
    const seg = store.getSegmentById('seg-yde-001')!;
    fixture.componentRef.setInput('segment', seg);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Boulevard du 20 Mai');
    expect(text).toContain('40 km/h');
    expect(text).toContain('50 km/h');
    expect(text).toContain('24108011');
    expect(text).toContain('Double sens');
    expect(text).toContain('Élevée');
    expect(text).toContain('Ajustement admin (actif)');
    expect(text).toContain('ne sont pas modifiables');
  });

  it('shows "–" for an UNKNOWN segment and never invents a speed limit', () => {
    const seg = store.getSegmentById('seg-yde-008')!;
    fixture.componentRef.setInput('segment', seg);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Tronçon sans nom');
    expect(text).toContain('Inconnue');
    expect(text).toContain('–');
  });

  it('validates speed limit range and mandatory reason, then confirms before emitting saveOverride', () => {
    const seg = store.getSegmentById('seg-yde-003')!;
    fixture.componentRef.setInput('segment', seg);
    fixture.detectChanges();

    let emitted: SetSpeedLimitInput | null = null;
    fixture.componentInstance.saveOverride.subscribe((val) => (emitted = val));

    const limitInput = fixture.nativeElement.querySelector('#override-limit') as HTMLInputElement;
    const reasonInput = fixture.nativeElement.querySelector('#override-reason') as HTMLTextAreaElement;
    const saveBtn = Array.from(fixture.nativeElement.querySelectorAll('button')).find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Enregistrer la limite'),
    ) as HTMLButtonElement;

    // Invalid limit
    limitInput.value = '250';
    limitInput.dispatchEvent(new Event('input'));
    saveBtn.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('5 et 130');
    expect(emitted).toBeNull();

    // Missing reason
    limitInput.value = '50';
    limitInput.dispatchEvent(new Event('input'));
    reasonInput.value = '';
    reasonInput.dispatchEvent(new Event('input'));
    saveBtn.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('motif');
    expect(emitted).toBeNull();

    // Valid input -> opens confirm dialog
    reasonInput.value = 'Panneau vérifié sur place';
    reasonInput.dispatchEvent(new Event('input'));
    saveBtn.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(emitted).toBeNull();

    // Confirm -> emits event
    const confirmBtn = Array.from(
      fixture.nativeElement.querySelectorAll('[role="dialog"] button'),
    ).find((b) => (b as HTMLButtonElement).textContent?.includes('Confirmer')) as HTMLButtonElement;
    confirmBtn.click();
    fixture.detectChanges();
    expect(emitted).toEqual({
      segmentId: 'seg-yde-003',
      limitKmh: 50,
      reason: 'Panneau vérifié sur place',
    });
  });

  it('requires confirmation before disabling an active admin override', () => {
    const seg = store.getSegmentById('seg-yde-001')!;
    fixture.componentRef.setInput('segment', seg);
    fixture.detectChanges();

    const disabledSpy = vi.fn();
    fixture.componentInstance.disableOverride.subscribe(disabledSpy);

    const disableBtn = Array.from(fixture.nativeElement.querySelectorAll('button')).find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Désactiver la limite admin'),
    ) as HTMLButtonElement;
    disableBtn.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();
    expect(disabledSpy).not.toHaveBeenCalled();

    const confirmBtn = Array.from(
      fixture.nativeElement.querySelectorAll('[role="dialog"] button'),
    ).find((b) => (b as HTMLButtonElement).textContent?.trim() === 'Désactiver') as HTMLButtonElement;
    confirmBtn.click();
    fixture.detectChanges();
    expect(disabledSpy).toHaveBeenCalledOnce();
    expect((disabledSpy.mock.calls[0][0] as DisableSpeedLimitInput).segmentId).toBe('seg-yde-001');
  });
});

describe('UnreliableSegmentsTableComponent (AD-5)', () => {
  it('renders paginated rows and emits segmentSelected when clicking a row or button', async () => {
    const store = new MockRoadsStore();
    await TestBed.configureTestingModule({
      imports: [UnreliableSegmentsTableComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(UnreliableSegmentsTableComponent);
    const page0 = store.getUnreliableSegments(0, 8);
    fixture.componentRef.setInput('page', page0);
    fixture.detectChanges();

    const selectedSpy = vi.fn();
    const pageSpy = vi.fn();
    fixture.componentInstance.segmentSelected.subscribe(selectedSpy);
    fixture.componentInstance.pageChange.subscribe(pageSpy);

    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows.length).toBe(8);

    (rows[0] as HTMLTableRowElement).click();
    expect((selectedSpy.mock.calls[0][0] as RoadSegment).id).toBe(page0.content[0].id);

    const nextBtn = Array.from(fixture.nativeElement.querySelectorAll('button')).find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Suivant'),
    ) as HTMLButtonElement;
    nextBtn.click();
    expect(pageSpy).toHaveBeenCalledWith(1);
  });
});

describe('DefaultLimitsTableComponent (AD-6)', () => {
  it('edits a default limit with validation and confirmation modal', async () => {
    const store = new MockRoadsStore();
    await TestBed.configureTestingModule({
      imports: [DefaultLimitsTableComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(DefaultLimitsTableComponent);
    fixture.componentRef.setInput('limits', store.getDefaultLimits());
    fixture.detectChanges();

    let emitted: UpdateDefaultLimitInput | null = null;
    fixture.componentInstance.updateDefault.subscribe((val) => (emitted = val));

    const editBtns = Array.from(fixture.nativeElement.querySelectorAll('button')).filter((b) =>
      (b as HTMLButtonElement).textContent?.includes('Modifier'),
    ) as HTMLButtonElement[];
    expect(editBtns.length).toBe(8);

    // Edit PRIMAIRE (index 2)
    editBtns[2].click();
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[type="number"]') as HTMLInputElement;
    input.value = '3';
    input.dispatchEvent(new Event('input'));

    const validateBtn = Array.from(fixture.nativeElement.querySelectorAll('button')).find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Valider'),
    ) as HTMLButtonElement;
    validateBtn.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(emitted).toBeNull();

    input.value = '80';
    input.dispatchEvent(new Event('input'));
    validateBtn.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();

    const confirmBtn = Array.from(
      fixture.nativeElement.querySelectorAll('[role="dialog"] button'),
    ).find((b) => (b as HTMLButtonElement).textContent?.includes('Confirmer')) as HTMLButtonElement;
    confirmBtn.click();
    fixture.detectChanges();

    expect(emitted).toEqual({ roadType: 'PRIMAIRE', limitKmh: 80 });
  });
});

describe('SpeedLimitImportComponent (AD-7)', () => {
  it('displays upload progress and line-by-line error report', async () => {
    const store = new MockRoadsStore();
    await TestBed.configureTestingModule({
      imports: [SpeedLimitImportComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(SpeedLimitImportComponent);
    const report = store.importFromContent(
      'modele-limites-vitesse.csv',
      SAMPLE_CSV_TEMPLATE,
      'admin@lightway.cm',
    );
    fixture.componentRef.setInput('progress', 100);
    fixture.componentRef.setInput('result', report);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('100 %');
    expect(text).toContain('modele-limites-vitesse.csv');
    expect(text).toContain('seg-inconnu');
    expect(text).toContain('250');

    const errorRows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(errorRows.length).toBe(2);
    expect(report.applied).toBe(2);
    expect(report.rejected).toBe(2);
  });
});

function stubCanvas2D(): void {
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    clearRect: vi.fn(),
    setLineDash: vi.fn(),
    arc: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
}

describe('RoadsMapPanelComponent (AD-2)', () => {
  beforeEach(async () => {
    stubCanvas2D();
    await TestBed.configureTestingModule({
      imports: [RoadsMapPanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders legend, filters, presets, and zoom warning when below minimum zoom', () => {
    const store = new MockRoadsStore();
    const fixture = TestBed.createComponent(RoadsMapPanelComponent);
    const yaoundeBbox = { minLat: 3.82, minLng: 11.49, maxLat: 3.9, maxLng: 11.55 };

    fixture.componentRef.setInput('segments', store.getSegmentsInBbox(yaoundeBbox));
    fixture.componentRef.setInput('filters', { roadTypes: [], sources: [] });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Yaoundé');
    expect(text).toContain('Douala');
    expect(text).toContain('Provenance des limites');
    expect(text).toContain('Admin');
    expect(text).toContain('OSM');
    expect(text).toContain('Défaut');
    expect(text).toContain('Inconnue');

    // Toggle source filter
    let emittedSources: string[] | null = null;
    fixture.componentInstance.filtersChange.subscribe((f) => (emittedSources = [...f.sources]));
    const adminChip = Array.from(fixture.nativeElement.querySelectorAll('button')).find((b) =>
      (b as HTMLButtonElement).textContent?.trim() === 'Admin',
    ) as HTMLButtonElement;
    adminChip.click();
    expect(emittedSources).toEqual(['OSM', 'DEFAULT', 'UNKNOWN']);

    fixture.destroy();
  });
});
