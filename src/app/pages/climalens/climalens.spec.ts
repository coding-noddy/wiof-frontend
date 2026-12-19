import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { AuthService } from 'src/app/services/auth.service';
import { GameScoresService } from 'src/app/services/game-scores.service';
import { ClimateEnlightenComponent } from '../climate-enlighten/climate-enlighten.component';
import { EVENTS, Game, closeQuarter, newGame, scorecard, toggleInvestment } from './climalens-engine';
import { ClimalensPage, LEARN, SAVE_KEY } from './climalens.page';

const CALM = () => 0.99; // the last event: a calm quarter

/** Plays all eight quarters with the same choices each time. */
function play(choose: (g: Game) => void, random = CALM): Game {
  let game = newGame(random);
  while (!game.over) {
    choose(game);
    game = closeQuarter(game, random);
  }
  return game;
}

describe('ClimaLens rules', () => {
  it('plays eight quarters, then stops', () => {
    const game = play(() => undefined);
    expect(game.quarter).toBe(8);
    expect(game.priceHistory.length).toBe(9);
    expect(closeQuarter(game)).toBe(game);
  });

  it('gives a D for doing nothing, and every pillar 0 to 25 points', () => {
    const card = scorecard(play(() => undefined));
    expect(card.grade).toBe('D');
    for (const points of Object.values(card.pillars)) {
      expect(points).toBeGreaterThanOrEqual(0);
      expect(points).toBeLessThanOrEqual(25);
    }
  });

  it('needs IoT and Analytics before AI, and drops AI with either of them', () => {
    const c = newGame(CALM).company;
    expect(toggleInvestment('ai', c, [])).toEqual([]);
    expect(toggleInvestment('ai', c, ['iot', 'ana'])).toEqual(['iot', 'ana', 'ai']);
    expect(toggleInvestment('iot', c, ['iot', 'ana', 'ai'])).toEqual(['ana']);
    c.owned = { iot: true, ana: true };
    expect(toggleInvestment('ai', c, [])).toEqual(['ai']);
  });

  it('never installs an AI engine without what it needs, or the same thing twice', () => {
    const game = newGame(CALM);
    game.decisions.investments = ['ai'];
    expect(closeQuarter(game, CALM).log.join()).not.toContain('AI optimisation');
  });

  it('exposes bold claims without proof, harder while an NGO is checking', () => {
    const bold = (event: number) => {
      const game = newGame(CALM);
      game.event = event;
      game.decisions.marketing = 'bold';
      return closeQuarter(game, CALM);
    };
    const calm = bold(EVENTS.length - 1);
    const checked = bold(EVENTS.findIndex((e) => e.effects.scrutiny));
    expect(calm.log.join()).toContain('Greenwashing exposed');
    expect(calm.company.reputation - checked.company.reputation).toBeCloseTo(6, 5);
  });

  it('turns down a green bond without a framework', () => {
    const game = newGame(CALM);
    game.decisions.funding = 'bond';
    expect(closeQuarter(game, CALM).company.debt).toBe(120);
    game.decisions.framework = 'gri';
    expect(closeQuarter(game, CALM).company.debt).toBe(145);
  });

  it('says so when there is too little cash to repay, and never repays more than is owed', () => {
    const game = newGame(CALM);
    game.decisions.funding = 'repay';
    game.company.cash = 10;
    expect(closeQuarter(game, CALM).log.join()).toContain('Not enough cash');
    game.company.cash = 40;
    game.company.debt = 4;
    expect(closeQuarter(game, CALM).company.debt).toBe(0);
  });

  it('takes 3 points for each time the Board steps in', () => {
    const game = play((g) => Object.assign(g.decisions, { framework: 'esrs', marketing: 'bold', people: 6, restoration: true }));
    expect(game.guardrails).toBeGreaterThan(0);
    expect(scorecard(game).penalty).toBe(3 * game.guardrails);
  });
});

describe('ClimalensPage', () => {
  let fixture: ComponentFixture<ClimalensPage>;
  let user$: BehaviorSubject<any>;
  let lastSaved$: BehaviorSubject<string | null>;
  let record: jasmine.Spy;
  const open = () => {
    fixture = TestBed.createComponent(ClimalensPage);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    return fixture.componentInstance;
  };
  const button = (text: string) =>
    Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find((b) => b.textContent!.includes(text))!;
  const click = (text: string) => {
    button(text).click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    sessionStorage.removeItem(SAVE_KEY);
    user$ = new BehaviorSubject(null);
    lastSaved$ = new BehaviorSubject<string | null>(null);
    record = jasmine.createSpy('record').and.returnValue('g1');
    await TestBed.configureTestingModule({
      declarations: [ClimalensPage],
      providers: [
        { provide: AuthService, useValue: { currentUser$: user$ } },
        { provide: GameScoresService, useValue: { lastSaved$, record } }
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    }).compileComponents();
  });
  afterEach(() => {
    fixture.nativeElement.remove();
    sessionStorage.removeItem(SAVE_KEY);
  });

  it('plays from the introduction to the scorecard and back', () => {
    open();
    click('Start Quarter 1');
    for (let q = 1; q <= 8; q++) {
      expect(fixture.nativeElement.textContent).toContain(`Quarter ${q} of 8`);
      click('Close the quarter');
      const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
      expect(dialog.open).toBeTrue();
      click(q < 8 ? `Go to Quarter ${q + 1}` : 'See the scorecard');
      expect(dialog.open).toBeFalse();
    }
    expect(fixture.nativeElement.textContent).toContain('Final scorecard');
    expect(record).toHaveBeenCalledOnceWith(jasmine.objectContaining({ grade: 'D' }), null);
    expect(button('Sign in with Google')).toBeTruthy();
    user$.next({ uid: 'u1' });
    lastSaved$.next('g1');
    fixture.detectChanges();
    expect(button('Sign in with Google')).toBeUndefined();
    expect(fixture.nativeElement.textContent).toContain('Your score is saved');
    click('Play again');
    expect(button('Start Quarter 1')).toBeTruthy();
  });

  it('keeps the game through a reload, and ignores a damaged one', () => {
    open();
    click('Start Quarter 1');
    click('GRI Standards');
    click('Close the quarter');
    fixture.nativeElement.remove();
    const again = open();
    expect(again.game?.quarter).toBe(2);
    expect(again.decisions.framework).toBe('gri');
    fixture.nativeElement.remove();
    sessionStorage.setItem(SAVE_KEY, '{"quarter":3}');
    expect(open().game).toBeNull();
  });

  it('keeps AI locked until IoT and Analytics are chosen', () => {
    open();
    click('Start Quarter 1');
    expect(button('AI optimisation').disabled).toBeTrue();
    click('IoT sensors');
    click('Analytics and KPI');
    expect(button('AI optimisation').disabled).toBeFalse();
  });

  it('warns before unproven bold claims', () => {
    open();
    click('Start Quarter 1');
    click('Bold green claims');
    expect(fixture.nativeElement.querySelector('.warn').textContent).toContain('greenwashing');
  });

  it('marks falling emissions and net debt as good, rising ones as bad', () => {
    const page = open();
    const game = play(() => undefined);
    game.previous = { ...game.company, emissions: game.company.emissions + 5, debt: game.company.debt - 9 };
    sessionStorage.setItem(SAVE_KEY, JSON.stringify(game));
    page.ngOnInit();
    const tile = (label: string) => page.tiles.find((t) => t.label === label)!;
    expect(tile('Emissions')).toEqual(jasmine.objectContaining({ change: -5, good: true }));
    expect(tile('Net debt')).toEqual(jasmine.objectContaining({ change: 9, good: false }));
  });

  it("points only to topics ClimatEnlighten's learning phases really have", () => {
    open();
    const topics = new ClimateEnlightenComponent({} as never).cards.flatMap((c) => c.topics);
    for (const pillar of Object.values(LEARN)) {
      expect(pillar.topics.length).toBeGreaterThan(0);
      for (const topic of pillar.topics) expect(topics).toContain(topic);
    }
  });
});
