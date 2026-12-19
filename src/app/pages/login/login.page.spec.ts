import { of } from 'rxjs';
import { LoginPage } from './login.page';

describe('LoginPage', () => {
  let auth: any;
  let page: LoginPage;

  beforeEach(() => {
    auth = { getAuth: () => of(null), login: jasmine.createSpy('login'), signInWithGoogle: jasmine.createSpy('signInWithGoogle') };
    page = new LoginPage(auth, { getRole: () => Promise.resolve('admin') } as any, { navigate: () => Promise.resolve(true) } as any);
    page.ngOnInit();
  });

  it('forgets the email and password when the visitor leaves (Ionic keeps the page in memory)', () => {
    page.email = 'asha@example.com';
    page.password = 'secret';
    page.error = 'x';
    page.ionViewDidLeave();
    expect([page.email, page.password, page.error]).toEqual(['', '', '']);
  });

  it('shows nothing when the Google window was just closed, and a reason when it was blocked', async () => {
    auth.signInWithGoogle.and.returnValue(Promise.reject({ code: 'auth/popup-closed-by-user' }));
    await page.onGoogleLogin();
    expect(page.error).toBe('');
    auth.signInWithGoogle.and.returnValue(Promise.reject({ code: 'auth/popup-blocked' }));
    await page.onGoogleLogin();
    expect(page.error).toContain('pop-ups');
  });
});
