import { NgZone } from '@angular/core';
import { fakeAsync, tick } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { IdleTimeoutService } from './idle-timeout.service';

const MINUTE = 60 * 1000;

describe('IdleTimeoutService', () => {
  let auth: any;
  let uiUtil: any;
  let playback: { videoPlaying: boolean };
  let service: IdleTimeoutService;
  let role: 'admin' | 'public';

  beforeEach(() => {
    auth = { currentUser$: new BehaviorSubject<any>({ uid: 'asha' }), logout: jasmine.createSpy('logout').and.returnValue(Promise.resolve()) };
    uiUtil = { presentToast: jasmine.createSpy('presentToast').and.returnValue(Promise.resolve()) };
    playback = { videoPlaying: false };
    role = 'admin';
    service = new IdleTimeoutService(auth, uiUtil, new NgZone({ enableLongStackTrace: false }), playback as any,
      { getRole: () => Promise.resolve(role) } as any);
  });

  afterEach(() => service.ngOnDestroy());

  it('warns an admin after 9 idle minutes and signs them out after 10', fakeAsync(() => {
    service.init();
    tick(9 * MINUTE);
    expect(uiUtil.presentToast).toHaveBeenCalledTimes(1);
    expect(auth.logout).not.toHaveBeenCalled();
    tick(MINUTE);
    expect(auth.logout).toHaveBeenCalledTimes(1);
  }));

  it('gives an ordinary member an hour, with a warning at 59 minutes', fakeAsync(() => {
    role = 'public';
    service.init();
    tick(58 * MINUTE);
    expect(uiUtil.presentToast).not.toHaveBeenCalled();
    tick(MINUTE);
    expect(uiUtil.presentToast).toHaveBeenCalledTimes(1);
    expect(auth.logout).not.toHaveBeenCalled();
    tick(MINUTE);
    expect(auth.logout).toHaveBeenCalledTimes(1);
  }));

  it('goes back to 10 minutes when an admin signs in after a member on the same browser', fakeAsync(() => {
    role = 'public';
    service.init();
    tick(MINUTE);
    auth.currentUser$.next(null);
    role = 'admin';
    auth.currentUser$.next({ uid: 'admin' });
    tick(10 * MINUTE);
    expect(auth.logout).toHaveBeenCalledTimes(1);
  }));

  it('never signs a member out while a video plays, and starts the clock again when it ends', fakeAsync(() => {
    playback.videoPlaying = true;
    service.init();
    tick(45 * MINUTE);
    expect(uiUtil.presentToast).not.toHaveBeenCalled();
    expect(auth.logout).not.toHaveBeenCalled();
    playback.videoPlaying = false;
    tick(20 * MINUTE);
    expect(auth.logout).toHaveBeenCalledTimes(1);
  }));

  it('counts the mouse wheel as activity (the page itself never scrolls)', fakeAsync(() => {
    service.init();
    tick(8 * MINUTE);
    document.dispatchEvent(new Event('wheel'));
    tick(8 * MINUTE);
    expect(auth.logout).not.toHaveBeenCalled();
    service.ngOnDestroy();
  }));
});
