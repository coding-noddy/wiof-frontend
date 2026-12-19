import { firstValueFrom, of } from 'rxjs';
import { BuddyService } from './buddy.service';

describe('BuddyService', () => {
  const species = (doc: any) => {
    const firestore = { collection: () => ({ doc: () => ({ valueChanges: () => of(doc) }) }) };
    return firstValueFrom(new BuddyService(firestore as any, {} as any, {} as any, {} as any).species('kea'));
  };

  it('keeps showing a switched-off species to the member who has it', async () => {
    expect((await species({ commonName: 'Kea', isActive: false, claimed: true }))?.slug).toBe('kea');
  });

  it('hides a switched-off species nobody has, and a missing one', async () => {
    expect(await species({ commonName: 'Kea', isActive: false, claimed: false })).toBeNull();
    expect(await species(undefined)).toBeNull();
  });

  it('counts switched-off species that members keep apart from the free ones', async () => {
    const all = [{ isActive: true, claimed: true }, { isActive: true, claimed: false }, { isActive: false, claimed: true }, { isActive: false, claimed: false }];
    const snap = (rows: any[]) => Promise.resolve({ size: rows.length, docs: rows.map((r) => ({ data: () => r })) });
    const ref = { get: () => snap(all), where: (f: string, _o: string, v: any) => ({ get: () => snap(all.filter((r: any) => r[f] === v)) }) };
    const service = new BuddyService({ collection: () => ({ ref }) } as any, {} as any, {} as any, { assertAdmin: () => Promise.resolve() } as any);
    expect(await service.poolCounts()).toEqual({ total: 4, claimed: 2, inactive: 1, kept: 1 });
  });
});
