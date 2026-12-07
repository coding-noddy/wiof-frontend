import { waitForAsync, ComponentFixture, TestBed } from '@angular/core/testing';
import { IonicModule } from '@ionic/angular';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { SiteSettingsService } from 'src/app/services/site-settings.service';
import { WiofFooterComponent } from './wiof-footer.component';

describe('WiofFooterComponent', () => {
  let component: WiofFooterComponent;
  let fixture: ComponentFixture<WiofFooterComponent>;
  const voiceMenu = new BehaviorSubject<boolean>(true);

  const links = (): string[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.footer-links a')).map((a) => a.getAttribute('href') || '');

  beforeEach(waitForAsync(() => {
    voiceMenu.next(true);
    TestBed.configureTestingModule({
      declarations: [WiofFooterComponent],
      imports: [IonicModule.forRoot(), RouterTestingModule],
      providers: [{ provide: SiteSettingsService, useValue: { voiceMenuEnabled$: voiceMenu } }]
    }).compileComponents();

    fixture = TestBed.createComponent(WiofFooterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }));

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('links the main pages, the member pages and the sitemap', () => {
    expect(links()).toEqual(jasmine.arrayContaining([
      '/take-action', '/voice', '/climatenlighten', '/my-journey', '/passport', '/my-library', '/sitemap'
    ]));
  });

  it('leaves Voice out while it is off in the menu', () => {
    voiceMenu.next(false);
    fixture.detectChanges();
    expect(links()).not.toContain('/voice');
    expect(links()).toContain('/take-action');
  });
});
