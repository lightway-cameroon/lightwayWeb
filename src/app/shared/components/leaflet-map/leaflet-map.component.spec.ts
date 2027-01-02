import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { LeafletMapComponent } from './leaflet-map.component';
import { MAP_CONFIG, DEFAULT_MAP_CONFIG } from '../../config/map.config';

describe('LeafletMapComponent (AD-1)', () => {
  let fixture: ComponentFixture<LeafletMapComponent>;
  let component: LeafletMapComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LeafletMapComponent],
      providers: [{ provide: MAP_CONFIG, useValue: DEFAULT_MAP_CONFIG }],
    }).compileComponents();

    fixture = TestBed.createComponent(LeafletMapComponent);
    component = fixture.componentInstance;
  });

  it('initializes Leaflet map with canvas renderer and visible OSM attribution', () => {
    let boundsEmitted = false;
    let mapReadyEmitted = false;

    component.mapReady.subscribe(() => (mapReadyEmitted = true));
    component.boundsChange.subscribe(() => (boundsEmitted = true));

    fixture.detectChanges();

    const map = component.getMapInstance();
    expect(map).not.toBeNull();
    expect(map?.options.preferCanvas).toBe(true);
    expect(mapReadyEmitted).toBe(true);
    expect(boundsEmitted).toBe(true);

    const attributionEl = fixture.nativeElement.querySelector('.leaflet-control-attribution');
    expect(attributionEl?.textContent).toContain("les contributeurs d'OpenStreetMap");

    fixture.destroy();
    expect(component.getMapInstance()).toBeNull();
  });
});
