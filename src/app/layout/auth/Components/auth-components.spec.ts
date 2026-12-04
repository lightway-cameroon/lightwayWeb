import { TestBed } from '@angular/core/testing';
import { AuthComponents } from './auth-components';

describe('AuthComponents', () => {
  let service: AuthComponents;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AuthComponents);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
