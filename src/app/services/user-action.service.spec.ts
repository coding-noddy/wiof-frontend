import { of } from 'rxjs';
import { UserActionService } from './user-action.service';
import { toCalendarDay } from './activity.service';

const denied = { code: 'permission-denied' };
const daily: any = { id: 'a1', repeatType: 'DAILY', elementIds: ['water'], version: 1 };

describe('UserActionService.completeAction (daily)', () => {
  let guardSet: jasmine.Spy;
  let actionSet: jasmine.Spy;
  let service: UserActionService;

  beforeEach(() => {
    guardSet = jasmine.createSpy('guardSet').and.returnValue(Promise.resolve());
    actionSet = jasmine.createSpy('actionSet').and.returnValue(Promise.resolve());
    const collection = (name: string) => ({ doc: () => ({ set: name === 'user_action_completions' ? guardSet : actionSet }) });
    service = new UserActionService({ firestore: { collection } } as any);
  });

  const status = (value: any) => spyOn(service, 'getUserActionStatus').and.returnValue(of(value));

  it('claims the day, then writes the completion', async () => {
    await service.completeAction('asha', daily);
    expect(guardSet).toHaveBeenCalledTimes(1);
    expect(actionSet.calls.mostRecent().args[0].lastCompletionDay).toBe(toCalendarDay(new Date()));
  });

  it('does nothing when today is already done', async () => {
    guardSet.and.returnValue(Promise.reject(denied));
    status({ lastCompletionDay: toCalendarDay(new Date()) });
    await service.completeAction('asha', daily);
    expect(actionSet).not.toHaveBeenCalled();
  });

  it('finishes a day whose completion was lost to a dropped connection', async () => {
    guardSet.and.returnValue(Promise.reject(denied));
    status({ lastCompletionDay: '2026-01-01' });
    await service.completeAction('asha', daily);
    expect(actionSet).toHaveBeenCalled();
  });

  it('is quiet when a second tap finds the first one finished it', async () => {
    guardSet.and.returnValue(Promise.reject(denied));
    status(null);
    actionSet.and.returnValue(Promise.reject(denied));
    await expectAsync(service.completeAction('asha', daily)).toBeResolved();
  });

  it('still reports a real failure', async () => {
    actionSet.and.returnValue(Promise.reject({ code: 'unavailable' }));
    await expectAsync(service.completeAction('asha', daily)).toBeRejected();
  });
});
