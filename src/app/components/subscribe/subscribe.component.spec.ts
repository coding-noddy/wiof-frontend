import { NEVER, Subject, of } from 'rxjs';
import { BehaviorSubject } from 'rxjs';
import { SubscribeComponent } from './subscribe.component';

describe('SubscribeComponent', () => {
  let service: any;
  let loader: any;
  let uiUtil: any;
  let component: SubscribeComponent;

  beforeEach(() => {
    localStorage.setItem('subscribed', 'true'); // no 10 s auto-open timer in these tests
    service = { subscribe: jasmine.createSpy('subscribe').and.returnValue(of(undefined)) };
    loader = { dismiss: jasmine.createSpy('dismiss') };
    uiUtil = { showLoader: () => Promise.resolve(loader), presentToast: jasmine.createSpy('presentToast') };
    component = new SubscribeComponent(service, uiUtil, { open$: NEVER } as any, { revealOpen$: new BehaviorSubject(false) } as any);
    component.ngOnInit();
  });

  afterEach(() => localStorage.removeItem('subscribed'));

  const fill = (email: string, lastName = '') => component.addSubscriberForm.setValue({ firstName: 'Asha', lastName, email });

  it('accepts capitals, long endings and a single name', () => {
    for (const email of ['Asha.Rao@Gmail.com', 'asha@rao.family', 'a+news@mail.example.co.in']) {
      fill(email);
      expect(component.addSubscriberForm.valid).withContext(email).toBeTrue();
    }
  });

  it('refuses what is not an email address', () => {
    for (const email of ['', 'asha', 'asha@gmail', 'asha@gmail.', 'asha rao@gmail.com', 'asha@gmail.c']) {
      fill(email);
      expect(component.addSubscriberForm.valid).withContext(email).toBeFalse();
    }
  });

  it('sends once for a double tap', async () => {
    const pending = new Subject<void>();
    service.subscribe.and.returnValue(pending);
    fill('asha@example.com');
    await Promise.all([component.onSubmit(), component.onSubmit()]);
    expect(service.subscribe).toHaveBeenCalledTimes(1);
    pending.next();
    pending.complete();
    expect(loader.dismiss).toHaveBeenCalled();
    expect(component.submitting).toBeFalse();
  });

  it('takes the loader down when the visitor leaves before the answer', async () => {
    service.subscribe.and.returnValue(NEVER);
    fill('asha@example.com');
    await component.onSubmit();
    component.ngOnDestroy();
    expect(loader.dismiss).toHaveBeenCalledTimes(1);
  });
});
