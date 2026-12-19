import { ElementRef, NgZone } from '@angular/core';
import { fakeAsync, tick } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { CEREMONY_ENABLED_KEY, RIBBON_CUT_KEY } from '../../services/launch-ceremony.service';
import { LaunchCurtainComponent, isCeremonyDay } from './launch-curtain.component';

describe('LaunchCurtainComponent', () => {
  let setting$: Subject<any>;
  let app: HTMLElement;
  let site: HTMLElement;
  let curtain: LaunchCurtainComponent;
  const clear = () => [RIBBON_CUT_KEY, CEREMONY_ENABLED_KEY, 'wiof_launch_ribbon_cut'].forEach((k) => localStorage.removeItem(k));

  beforeEach(() => {
    clear();
    setting$ = new Subject();
    app = document.createElement('div');
    site = app.appendChild(document.createElement('main'));
    const host = app.appendChild(document.createElement('div'));
    curtain = new LaunchCurtainComponent({ watch: () => setting$ } as any, new ElementRef(host), new NgZone({ enableLongStackTrace: false }));
  });

  afterEach(() => {
    curtain.ngOnDestroy();
    clear();
  });

  it('counts only 1 January 2027, Indian time, as the ceremony day', () => {
    expect(isCeremonyDay(Date.parse('2026-12-31T23:59:59+05:30'))).toBeFalse();
    expect(isCeremonyDay(Date.parse('2027-01-01T00:00:00+05:30'))).toBeTrue();
    expect(isCeremonyDay(Date.parse('2027-01-01T23:59:59+05:30'))).toBeTrue();
    expect(isCeremonyDay(Date.parse('2027-01-02T00:00:00+05:30'))).toBeFalse();
  });

  it('shows again to someone who cut the October ribbon', () => {
    localStorage.setItem('wiof_launch_ribbon_cut', 'true');
    curtain.ngOnInit();
    setting$.next({ enabled: true, ribbonLocked: false });
    expect(curtain.state).toBe('closed');
    expect(curtain.locked).toBeFalse();
  });

  it('never shows once this ribbon is cut', () => {
    localStorage.setItem(RIBBON_CUT_KEY, 'true');
    curtain.ngOnInit();
    expect(setting$.observed).toBeFalse();
    expect(curtain.state).toBe('hidden');
  });

  it('stays away when the switch is off', () => {
    curtain.ngOnInit();
    setting$.next({ enabled: false, ribbonLocked: false });
    expect(curtain.state).toBe('hidden');
    expect(site.hasAttribute('inert')).toBeFalse();
  });

  it('opens the site after the ribbon is cut, and remembers it', fakeAsync(() => {
    curtain.ngOnInit();
    setting$.next({ enabled: true, ribbonLocked: false });
    expect(site.hasAttribute('inert')).toBeTrue();
    curtain.cutRibbon();
    tick(8000);
    expect(curtain.state).toBe('hidden');
    expect(site.hasAttribute('inert')).toBeFalse();
    expect(localStorage.getItem(RIBBON_CUT_KEY)).toBe('true');
  }));

  it('lets the visitor in after 8 seconds if the setting never arrives', fakeAsync(() => {
    localStorage.setItem(CEREMONY_ENABLED_KEY, 'true');
    curtain.ngOnInit();
    expect(curtain.state).toBe('closed');
    expect(curtain.confirmed).toBeFalse();
    tick(8000);
    expect(curtain.state).toBe('hidden');
    expect(localStorage.getItem(RIBBON_CUT_KEY)).toBeNull();
  }));

  it('treats Escape as Skip, unless the ribbon is locked, and keeps it from pop-ups behind', () => {
    const behind = jasmine.createSpy('behind');
    document.addEventListener('keydown', behind);
    const escape = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    curtain.ngOnInit();
    setting$.next({ enabled: true, ribbonLocked: true });
    escape();
    expect(curtain.state).toBe('closed');
    setting$.next({ enabled: true, ribbonLocked: false });
    escape();
    expect(curtain.state).toBe('hidden');
    expect(behind).not.toHaveBeenCalled();
    document.removeEventListener('keydown', behind);
  });
});
