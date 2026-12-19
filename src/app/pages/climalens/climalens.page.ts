import { Component, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from 'src/app/services/auth.service';
import { GameScoresService } from 'src/app/services/game-scores.service';
import {
  CLAIMS_NEED,
  Company,
  Decisions,
  EVENTS,
  FRAMEWORKS,
  FUNDING,
  FrameworkId,
  FundingId,
  GRADE_FROM,
  Game,
  GameEvent,
  Grade,
  INVESTMENTS,
  INVESTMENT_IDS,
  InvestmentId,
  MARKETING,
  MarketingId,
  PEOPLE,
  Pillar,
  QUARTERS,
  RESTORATION_COST,
  Scorecard,
  canInvest,
  claimStrength,
  closeQuarter,
  credibility,
  newGame,
  scorecard,
  sustainabilityProof,
  toggleInvestment
} from './climalens-engine';

/** A game in progress, so a reload (or pull to refresh) doesn't lose it. This tab only. */
export const SAVE_KEY = 'wiof_climalens_game';

interface Tile {
  label: string;
  hint?: string;
  value: string;
  /** Since last quarter, rounded; 0 shows no arrow. */
  change: number;
  good: boolean;
}

const GRADE_TEXT: Record<Grade, string> = {
  A: 'Sustainable value creator: profit, brand, people and planet moved together.',
  B: 'A solid result. Join the pillars up a little more to reach an A.',
  C: 'You kept the company healthy, but some pillars were left behind.',
  D: 'The company survived, but little moved forward. Look at how strategy, people and proof connect.'
};

/** Where to go next for each pillar. The topics are ClimatEnlighten's own (its learning phases). */
export const LEARN: Record<Pillar, { name: string; tip: string; topics: string[] }> = {
  economics: {
    name: 'Economics',
    tip: 'Spread big investments over several quarters, and keep the EBITDA margin above 10% so the Board never has to step in.',
    topics: ['Climate Risk Assessment — Physical & Transition Risks', 'Carbon Accounting and Scope  1, 2 & 3']
  },
  marketing: {
    name: 'Marketing and brand',
    tip: 'Reputation grows from credible reporting and real progress. Build the proof first, then talk about it.',
    topics: ['Materiality Matrix and GRI Reporting', 'BRSR, CSRD, TCFD, SASB and other reporting standards']
  },
  sustainability: {
    name: 'Sustainability',
    tip: 'Solar and wind cut emissions the most. Map habitats with GIS before paying for restoration.',
    topics: ['Regeneration and Nature Based Solutions', 'Solar Energy', 'Wind Energy', 'IoT and Analytics for EHS and Sustainability']
  },
  people: {
    name: 'People',
    tip: 'Engaged teams deliver more from every project. Culture programmes pay off most when they start early.',
    topics: ['Foundations of Sustainability : The Environmental Movement, Triple Bottom Line and ESG', 'Principles of EHS and Auditing Standards']
  }
};

/**
 * ClimaLens, ClimatEnlighten's strategy game (docs/CLIMALENS.md): run a
 * company for eight quarters and balance money, brand, planet and people.
 * The rules are in climalens-engine.ts; this page only shows them.
 */
@Component({
  selector: 'app-climalens',
  templateUrl: './climalens.page.html',
  styleUrls: ['./climalens.page.scss'],
  standalone: false
})
export class ClimalensPage implements OnInit {
  readonly quarters = QUARTERS;
  readonly frameworks = Object.entries(FRAMEWORKS).map(([id, f]) => ({ id: id as FrameworkId, ...f }));
  readonly marketing = Object.entries(MARKETING).map(([id, m]) => ({ id: id as MarketingId, ...m }));
  readonly investments = INVESTMENT_IDS.map((id) => ({ id, ...INVESTMENTS[id] }));
  readonly funding = Object.entries(FUNDING).map(([id, f]) => ({ id: id as FundingId, ...f }));
  readonly people = PEOPLE;
  readonly restorationCost = RESTORATION_COST;
  readonly claimsNeed = CLAIMS_NEED;
  readonly gradeFrom = GRADE_FROM;
  readonly gradeText = GRADE_TEXT;
  readonly learn = LEARN;

  game: Game | null = null;
  tiles: Tile[] = [];
  result: Scorecard | null = null;
  pillars: { id: Pillar; name: string; points: number }[] = [];
  /** The message after a quarter closes. */
  receipt = { title: '', text: '', button: '' };

  private readonly auth = inject(AuthService);
  private readonly scores = inject(GameScoresService);
  readonly user = toSignal(this.auth.currentUser$, { initialValue: null });
  readonly lastSaved = toSignal(this.scores.lastSaved$, { initialValue: null });
  /** The score of the game just finished; null on a scorecard reopened by a reload. */
  scoreId: string | null = null;
  signingIn = false;

  @ViewChild(IonContent) content?: IonContent;
  @ViewChild('receiptDialog') receiptDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('stage') stage?: ElementRef<HTMLElement>;

  ngOnInit(): void {
    this.show(this.load());
  }

  start(): void {
    this.show(newGame());
    this.toTop();
  }

  /** Back to the introduction; the finished game is forgotten. */
  restart(): void {
    this.show(null);
    this.toTop();
  }

  // ── The quarter's decisions ────────────────────────────────────────

  get company(): Company {
    return this.game!.company;
  }

  get decisions(): Decisions {
    return this.game!.decisions;
  }

  get event(): GameEvent {
    return EVENTS[this.game!.event];
  }

  set<K extends keyof Decisions>(key: K, value: Decisions[K]): void {
    this.decisions[key] = value;
    this.save();
  }

  toggle(id: InvestmentId): void {
    this.set('investments', toggleInvestment(id, this.company, this.decisions.investments));
  }

  chosen(id: InvestmentId): boolean {
    return this.decisions.investments.includes(id);
  }

  available(id: InvestmentId): boolean {
    return canInvest(id, this.company, this.decisions.investments);
  }

  get credibility(): number {
    return credibility(this.decisions.framework, this.company.owned);
  }

  get proof(): number {
    return sustainabilityProof(this.company);
  }

  get claimStrength(): number {
    return claimStrength(this.company, this.decisions.framework);
  }

  get investmentCost(): number {
    return this.decisions.investments.reduce((sum, id) => sum + INVESTMENTS[id].cost, 0);
  }

  get runningCost(): number {
    const d = this.decisions;
    return MARKETING[d.marketing].cost + FRAMEWORKS[d.framework].cost + d.people + (d.restoration ? RESTORATION_COST : 0);
  }

  /** Investing more than the cash in hand and this quarter's funding. */
  get overspends(): boolean {
    const raised = this.decisions.funding === 'bond' || this.decisions.funding === 'equity' ? 25 : 0;
    return this.investmentCost > this.company.cash + raised;
  }

  close(): void {
    if (!this.game || this.game.over || this.receiptDialog?.nativeElement.open) return;
    const closed = this.game.quarter;
    const next = closeQuarter(this.game);
    this.receipt = {
      title: `Quarter ${closed} closed`,
      text: next.over
        ? 'All eight quarters are complete. Your final scorecard is ready.'
        : `Quarter ${next.quarter} has started. Look at your results and the new event before you decide.`,
      button: next.over ? 'See the scorecard' : `Go to Quarter ${next.quarter}`
    };
    this.show(next);
    if (this.result) this.recordScore(this.result, next.guardrails);
    this.receiptDialog?.nativeElement.showModal();
  }

  private recordScore({ total, grade, pillars }: Scorecard, guardrails: number): void {
    const points = (n: number) => Math.round(n * 10) / 10;
    this.scoreId = this.scores.record({
      total: points(total),
      grade,
      economics: points(pillars.economics),
      marketing: points(pillars.marketing),
      sustainability: points(pillars.sustainability),
      people: points(pillars.people),
      guardrails
    }, this.user());
  }

  /** Signing in saves the score by itself (GameScoresService). */
  async signIn(): Promise<void> {
    if (this.signingIn) return;
    this.signingIn = true;
    try {
      await this.auth.signInWithGoogle();
    } catch {
      // Closed the Google window, or told why it failed: stay here.
    } finally {
      this.signingIn = false;
    }
  }

  /** Runs for the button and for Escape alike. */
  onReceiptClosed(): void {
    this.toTop();
  }

  // ── Showing it ─────────────────────────────────────────────────────

  private show(game: Game | null): void {
    this.game = game;
    this.tiles = game ? this.makeTiles(game) : [];
    const result = game?.over ? scorecard(game) : null;
    this.result = result;
    this.pillars = result
      ? (Object.keys(LEARN) as Pillar[]).map((id) => ({ id, name: LEARN[id].name, points: result.pillars[id] }))
      : [];
    this.save();
  }

  private makeTiles(game: Game): Tile[] {
    const now = game.company;
    const was = game.previous;
    const tile = (label: string, read: (c: Company) => number, format: (n: number) => string, lowerIsBetter = false, hint?: string): Tile => {
      const change = was ? Math.round((read(now) - read(was)) * 10) / 10 : 0;
      return { label, hint, value: format(read(now)), change, good: change > 0 !== lowerIsBetter };
    };
    const whole = (n: number) => n.toFixed(0);
    const millions = (n: number) => `${n <= -0.5 ? '−' : ''}$${Math.abs(n).toFixed(0)}M`;

    const money = [
      tile('Revenue', (c) => c.revenue, millions, false, 'This quarter'),
      tile('EBITDA', (c) => c.ebitda, (n) => `$${n.toFixed(1)}M`, false, 'Profit before interest, tax and depreciation'),
      tile('Share price', (c) => c.price, (n) => `$${n.toFixed(2)}`)
    ];
    const emissions = tile('Emissions', (c) => c.emissions, whole, true, 'You started at 100');
    const nature = tile('Biodiversity', (c) => c.biodiversity, whole, false, 'Nature around your sites');
    if (game.over) {
      return [...money, tile('Net debt', (c) => c.debt - c.cash, millions, true, 'Debt less cash'), emissions, nature];
    }
    return [
      ...money,
      tile('Debt', (c) => c.debt, millions, true),
      tile('Cash', (c) => c.cash, millions),
      tile('Reputation', (c) => c.reputation, whole, false, 'How much people trust you'),
      tile('Salience', (c) => c.salience, whole, false, 'How easily buyers think of you'),
      emissions,
      nature,
      tile('Engagement', (c) => c.engagement, whole, false, 'How committed your people are')
    ];
  }

  abs(n: number): string {
    return Math.abs(n).toFixed(1);
  }

  /** The share price line, as SVG points in a 300 × 76 box. */
  get pricePoints(): string {
    const prices = this.game!.priceHistory;
    const max = Math.max(...prices) * 1.1;
    const min = Math.min(...prices) * 0.9;
    return prices.map((p, i) => `${(4 + (i / QUARTERS) * 292).toFixed(1)},${(72 - ((p - min) / (max - min)) * 68).toFixed(1)}`).join(' ');
  }

  get priceLabel(): string {
    return `Share price from the start: ${this.game!.priceHistory.map((p) => `$${p.toFixed(2)}`).join(', ')}`;
  }

  /** Top of the game, with its heading focused so a screen reader starts there. */
  private toTop(): void {
    setTimeout(() => {
      const stage = this.stage?.nativeElement;
      if (!stage) return;
      stage.querySelector<HTMLElement>('[data-heading]')?.focus({ preventScroll: true });
      void this.content?.scrollToPoint(0, stage.offsetTop, 200);
    });
  }

  // ── Keeping a game through a reload ────────────────────────────────

  private save(): void {
    try {
      if (this.game) sessionStorage.setItem(SAVE_KEY, JSON.stringify(this.game));
      else sessionStorage.removeItem(SAVE_KEY);
    } catch {
      // Storage blocked: the game just doesn't survive a reload.
    }
  }

  private load(): Game | null {
    try {
      const game = JSON.parse(sessionStorage.getItem(SAVE_KEY) || 'null') as Game | null;
      const sound = !!game && game.quarter >= 1 && game.quarter <= QUARTERS && !!EVENTS[game.event]
        && Number.isFinite(game.company?.price) && !!FRAMEWORKS[game.decisions?.framework] && Array.isArray(game.priceHistory);
      return sound ? game : null;
    } catch {
      return null;
    }
  }
}
