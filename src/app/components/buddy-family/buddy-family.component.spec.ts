import { TestBed } from '@angular/core/testing';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { Router } from '@angular/router';
import { BehaviorSubject, firstValueFrom, of } from 'rxjs';
import { BuddySpecies } from 'src/app/models/Buddy';
import { BuddyService } from 'src/app/services/buddy.service';
import { BuddyFamilyComponent } from './buddy-family.component';

const sp = (slug: string, commonName: string, element = 'air'): BuddySpecies => ({
  slug, commonName, element, group: 'Bird', no: 1, scientificName: 'X', wikidataId: 'Q1', isActive: true, claimed: true,
  photo: { card: 'c', og: 'o', avatar: 'a', author: 'A', licence: 'CC BY 4.0', sourceUrl: 's' }
} as BuddySpecies);

describe('BuddyFamilyComponent', () => {
  let open$: BehaviorSubject<boolean>;
  let state$: BehaviorSubject<any>;
  let list: BuddySpecies[];
  let queried: string[];
  let stories: Set<string>;

  function make(element: string): BuddyFamilyComponent {
    const firestore = {
      collection: (_name: string, q: (ref: any) => any) => {
        const ref: any = { where: (field: string, _op: string, value: unknown) => { queried.push(`${field}=${value}`); return ref; } };
        q(ref);
        return { valueChanges: () => of(list) };
      }
    };
    TestBed.configureTestingModule({
      declarations: [BuddyFamilyComponent],
      providers: [
        { provide: AngularFirestore, useValue: firestore },
        { provide: BuddyService, useValue: { open$, state: state$, openReveal$: { next: () => {} }, storySlugsIn: () => of(stories) } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } }
      ]
    });
    const c = TestBed.createComponent(BuddyFamilyComponent).componentInstance;
    c.element = element;
    c.ngOnChanges();
    return c;
  }

  beforeEach(() => {
    open$ = new BehaviorSubject<boolean>(true);
    state$ = new BehaviorSubject<any>(null);
    list = [sp('kea', 'Kea'), sp('barn-owl', 'Barn Owl'), sp('white-tailed-eagle', 'White-tailed Eagle')];
    queried = [];
    stories = new Set<string>();
  });

  it('keeps a species that was switched off after a member got it', async () => {
    list[0].isActive = false;
    const view = await firstValueFrom(make('air').view$);
    expect(view!.members.map((s) => s.slug)).toContain('kea');
  });

  it('puts buddies with a published story next, after your own', async () => {
    stories = new Set(['white-tailed-eagle']);
    const view = await firstValueFrom(make('air').view$);
    expect(view!.members.map((s) => s.slug)).toEqual(['white-tailed-eagle', 'barn-owl', 'kea']);
    expect(view!.stories.has('white-tailed-eagle')).toBeTrue();
  });

  it("asks only for claimed species of the page's element, and invites guests to sign in", async () => {
    const view = await firstValueFrom(make('Air').view$);
    expect(queried).toEqual(['claimed=true', 'element=air']);
    expect(view!.name).toBe('Air');
    expect(view!.members.map((s) => s.slug)).toEqual(['barn-owl', 'kea', 'white-tailed-eagle']);
    expect(view!.invite).toBe('sign-in');
  });

  it("puts the member's own buddy first and stops inviting them", async () => {
    state$.next({ uid: 'u', available: true, species: sp('white-tailed-eagle', 'White-tailed Eagle') });
    const view = await firstValueFrom(make('air').view$);
    expect(view!.mineSlug).toBe('white-tailed-eagle');
    expect(view!.members[0].slug).toBe('white-tailed-eagle');
    expect(view!.invite).toBeNull();
  });

  it('shows nothing while WIOF Buddy is closed, on Energy or Spirit, or with no buddies yet', async () => {
    open$.next(false);
    expect(await firstValueFrom(make('air').view$)).toBeNull();
    TestBed.resetTestingModule();
    open$.next(true);
    expect(await firstValueFrom(make('energy').view$)).toBeNull();
    TestBed.resetTestingModule();
    list = [];
    expect(await firstValueFrom(make('water').view$)).toBeNull();
  });
});
