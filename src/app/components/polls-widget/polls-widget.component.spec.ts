import { BehaviorSubject, NEVER, Subject, of } from 'rxjs';
import { PollsWidgetComponent } from './polls-widget.component';

const KEY = 'wiof_poll_voted_p1';

describe('PollsWidgetComponent', () => {
  let polls: any;
  let user$: BehaviorSubject<any>;
  let questions$: BehaviorSubject<any[]>;
  let loader: any;
  let widget: PollsWidgetComponent;

  beforeEach(() => {
    localStorage.removeItem(KEY);
    user$ = new BehaviorSubject<any>(null);
    questions$ = new BehaviorSubject<any[]>([{ pollId: 'p1', question: 'Q?', options: ['Yes', 'No'] }]);
    loader = { dismiss: jasmine.createSpy('dismiss') };
    polls = {
      hasEmailVoted: jasmine.createSpy('hasEmailVoted').and.returnValue(of({ voted: false })),
      savePolls: jasmine.createSpy('savePolls').and.returnValue(of({})),
      getPollResults: () => of({ totalVotes: 0, optionCounts: {} })
    };
    widget = new PollsWidgetComponent(
      polls,
      { getPollQuestion: () => questions$ } as any,
      {} as any,
      { showLoader: () => Promise.resolve(loader), presentToast: () => Promise.resolve() } as any,
      { applyPollResultCounts: () => undefined } as any,
      { hasUserVoted: () => Promise.resolve({ voted: false }), logPollVote: () => Promise.resolve() } as any,
      { currentUser$: user$ } as any,
      { snapshot: { queryParamMap: { get: () => null } } } as any
    );
  });

  afterEach(() => {
    widget.ngOnDestroy();
    localStorage.removeItem(KEY);
  });

  it('counts a double tap once, even while the email check runs', async () => {
    const check = new Subject<any>();
    polls.hasEmailVoted.and.returnValue(check);
    widget.ngOnInit();
    widget.wiofPollsForm.setValue({ option: 'option1', email: 'asha@example.com' });
    const taps = [widget.submit(), widget.submit()];
    check.next({ voted: false });
    check.complete();
    await Promise.all(taps);
    expect(polls.savePolls).toHaveBeenCalledTimes(1);
    expect(loader.dismiss).toHaveBeenCalledTimes(1);
  });

  it('can vote again after a vote that failed the email check', async () => {
    polls.hasEmailVoted.and.returnValue(of({ voted: true }));
    widget.ngOnInit();
    widget.wiofPollsForm.setValue({ option: 'option1', email: 'asha@example.com' });
    await widget.submit();
    expect(polls.savePolls).not.toHaveBeenCalled();
    expect(widget.submitting).toBeFalse();
  });

  it('remembers a guest who voted here, also when the sign-in state arrives after the poll', () => {
    localStorage.setItem(KEY, JSON.stringify({ option: 'Yes' }));
    widget.ngOnInit();
    expect(widget.hasVoted).toBeTrue();
    user$.next(null);
    expect(widget.hasVoted).toBeTrue();
    expect(widget.votedOption).toBe('Yes');
  });

  it('takes the loader down when the visitor leaves before the answer', async () => {
    polls.savePolls.and.returnValue(NEVER);
    widget.ngOnInit();
    widget.wiofPollsForm.setValue({ option: 'option1', email: '' });
    await widget.submit();
    widget.ngOnDestroy();
    expect(loader.dismiss).toHaveBeenCalledTimes(1);
    spyOn(widget, 'ngOnDestroy'); // afterEach: already destroyed
  });
});
