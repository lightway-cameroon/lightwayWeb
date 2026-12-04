import { TestBed } from '@angular/core/testing';
import { AuthServiceSession } from './auth-service-session';

describe('AuthServiceSession', () => {
  let service: AuthServiceSession;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AuthServiceSession);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
