/**
 * ClimaLens: the rules of the strategy game (docs/CLIMALENS.md). The player
 * is the CEO of a listed mid-size manufacturer for eight quarters.
 *
 * The model and its numbers are the founder's (ClimaLens.html, 19 Dec 2026).
 * What differs is listed in docs/CLIMALENS.md. Nothing here touches the
 * page, so the rules can be tested and simulated on their own.
 */

export const QUARTERS = 8;

export type FrameworkId = 'none' | 'gri' | 'issb' | 'brsr' | 'esrs';
export type MarketingId = 'none' | 'perf' | 'purpose' | 'bold';
export type InvestmentId = 'iot' | 'ana' | 'ai' | 'gis' | 'sol';
export type FundingId = 'none' | 'bond' | 'equity' | 'repay';
export type PeopleCost = 0 | 3 | 6;

export interface Framework {
  name: string;
  /** How much proof it lends to claims, 0 to 1. */
  credibility: number;
  /** $M a quarter. */
  cost: number;
  short: string;
  /** What it asks for in real life. */
  about: string;
}

export const FRAMEWORKS: Record<FrameworkId, Framework> = {
  none: { name: 'No framework', credibility: 0, cost: 0, short: 'Free, but investors have nothing to go on.', about: 'No structured reporting. Investors, staff and customers see little.' },
  gri: {
    name: 'GRI Standards', credibility: 0.35, cost: 1.5, short: "Reports the company's impact on the world.",
    about: "Global Reporting Initiative: the company's most significant impacts on the economy, environment and people, such as emissions, biodiversity and working conditions."
  },
  issb: {
    name: 'ISSB (IFRS S1 and S2)', credibility: 0.55, cost: 2.5, short: 'Written for investors: links climate to financials.',
    about: 'Sustainability and climate risks and opportunities that could affect cash flow, access to finance or cost of capital. IFRS S2 builds on the TCFD recommendations, and the SASB Standards support it industry by industry.'
  },
  brsr: {
    name: 'BRSR (SEBI, India)', credibility: 0.5, cost: 2, short: "Required for India's top 1,000 listed companies.",
    about: 'Business Responsibility and Sustainability Reporting. Its BRSR Core covers measures such as greenhouse gas, energy and water footprints, waste, employee wellbeing and safety, and gender diversity.'
  },
  esrs: {
    name: 'CSRD / ESRS (EU)', credibility: 0.7, cost: 4, short: 'The most demanding, and the most credible here.',
    about: "The EU's standards for its largest companies. Double materiality: the company's impact on people and planet, and sustainability's effect on the company's finances. Reports are checked by an independent assurer."
  }
};

export interface Marketing {
  name: string;
  cost: number;
  salience: number;
  reputation: number;
  growth: number;
  short: string;
}

export const MARKETING: Record<MarketingId, Marketing> = {
  none: { name: 'Hold marketing', cost: 0, salience: 0, reputation: 0, growth: 0, short: 'Saves cash. Buyers slowly forget you.' },
  perf: { name: 'Performance push', cost: 6, salience: 2, reputation: 0, growth: 0.03, short: 'Promotions and ads. Sells now.' },
  purpose: { name: 'Purpose-led brand', cost: 8, salience: 4, reputation: 2, growth: 0.01, short: 'Shares real progress. Builds trust once there is progress to share (proof of 35 or more).' },
  bold: { name: 'Bold green claims', cost: 10, salience: 7, reputation: 5, growth: 0.015, short: 'Gets you noticed, but only works if you can prove it.' }
};

export interface Investment {
  name: string;
  cost: number;
  needs?: InvestmentId[];
  short: string;
}

export const INVESTMENTS: Record<InvestmentId, Investment> = {
  iot: { name: 'IoT sensors and smart metering', cost: 12, short: 'Live energy and water data. Emissions down by up to 5%, and more credible reports.' },
  ana: { name: 'Analytics and KPI dashboard', cost: 8, short: 'Cleaner data. The biggest lift to reporting credibility.' },
  ai: { name: 'AI optimisation engine', cost: 15, needs: ['iot', 'ana'], short: 'Needs IoT and Analytics. Emissions down by up to 7%, running costs by 3%.' },
  gis: { name: 'GIS habitat mapping', cost: 10, short: 'Maps biodiversity risk. Restoration works 1.5 times better, and droughts hurt less.' },
  sol: { name: 'On-site solar and wind', cost: 22, short: 'Emissions down by up to 15%, so a higher carbon price hurts less.' }
};
export const INVESTMENT_IDS = Object.keys(INVESTMENTS) as InvestmentId[];
export const RESTORATION_COST = 5;

export const PEOPLE: { cost: PeopleCost; name: string; engagement: number; short: string }[] = [
  { cost: 0, name: 'No programme', engagement: -1.5, short: 'Engagement drifts down.' },
  { cost: 3, name: 'Training and change support', engagement: 1, short: 'Engagement up a little. Projects land better.' },
  { cost: 6, name: 'Culture and incentives', engagement: 3.5, short: 'Engagement up strongly.' }
];

export const REPAYMENT = 15;
export const FUNDING: Record<FundingId, { name: string; short: string }> = {
  none: { name: 'No funding move', short: 'Keep the balance sheet as it is.' },
  bond: { name: 'Green bond: +$25M cash, +$25M debt', short: 'Investors want a credible framework first (credibility of 0.30 or more). Lifts reputation.' },
  equity: { name: 'Share issue: +$25M cash', short: "New shares. Dilutes today's shareholders." },
  repay: { name: `Repay $${REPAYMENT}M of debt`, short: 'Less debt, less interest.' }
};

/** What an event changes for the one quarter it's in. */
interface Effects { mandate?: boolean; scrutiny?: boolean; growth?: number; boom?: boolean; multiple?: number; cost?: number; }
export interface GameEvent {
  name: string;
  text: string;
  effects: Effects;
  /** A change that happens as the quarter opens, and lasts. */
  onStart?: (s: Company) => void;
}

export const EVENTS: GameEvent[] = [
  { name: 'Carbon price jumps 40%', text: 'A higher carbon tax, or fewer permits in the carbon market. The more you emit, the more it costs, from now on.', effects: {}, onStart: (s) => { s.carbonPrice *= 1.4; } },
  { name: 'Reporting becomes mandatory', text: 'The regulator now requires sustainability reporting. With no framework this quarter, you pay a fine and lose trust.', effects: { mandate: true } },
  { name: 'An NGO checks green claims', text: 'Campaigners are examining green claims across your industry. Claims without proof are punished harder this quarter.', effects: { scrutiny: true } },
  { name: 'Recession', text: 'Demand softens across the economy.', effects: { growth: -0.03 } },
  { name: 'Green consumer boom', text: 'Shoppers are choosing sustainable brands. Purpose-led marketing works better this quarter.', effects: { growth: 0.025, boom: true } },
  { name: 'Drought and habitat loss', text: 'Nature around your sites has taken a hit. GIS mapping softens the blow.', effects: {}, onStart: (s) => { s.biodiversity -= s.owned.gis ? 2 : 5; } },
  { name: 'ESG funds are buying', text: 'Large funds are moving into sustainability leaders, so investors will pay more for your shares.', effects: { multiple: 1 } },
  { name: 'Supply-chain shock', text: 'Input costs jump by $4M this quarter.', effects: { cost: 4 } },
  { name: 'A calm quarter', text: 'No outside shocks. Make your own luck.', effects: {} }
];

/** The company. Money is in $M; scores run 0 to 100. */
export interface Company {
  revenue: number;
  ebitda: number;
  cash: number;
  debt: number;
  shares: number;
  price: number;
  reputation: number;
  salience: number;
  emissions: number;
  biodiversity: number;
  engagement: number;
  carbonPrice: number;
  owned: Partial<Record<InvestmentId, boolean>>;
}

export interface Decisions {
  framework: FrameworkId;
  marketing: MarketingId;
  people: PeopleCost;
  restoration: boolean;
  funding: FundingId;
  investments: InvestmentId[];
}

/** Plain data only, so a game can be saved and reopened as JSON. */
export interface Game {
  quarter: number;
  over: boolean;
  company: Company;
  /** The company before the quarter that just closed, for the arrows. */
  previous: Company | null;
  decisions: Decisions;
  event: number;
  priceHistory: number[];
  /** Quarters in which the Board had to step in. */
  guardrails: number;
  log: string[];
}

const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x));
const START_PRICE = 8.2;

export function newGame(random: () => number = Math.random): Game {
  const game: Game = {
    quarter: 1,
    over: false,
    company: {
      revenue: 100, ebitda: 22, cash: 40, debt: 120, shares: 100, price: START_PRICE, reputation: 55, salience: 40,
      emissions: 100, biodiversity: 40, engagement: 60, carbonPrice: 0.05, owned: {}
    },
    previous: null,
    decisions: { framework: 'none', marketing: 'none', people: 0, restoration: false, funding: 'none', investments: [] },
    event: 0,
    priceHistory: [START_PRICE],
    guardrails: 0,
    log: []
  };
  openQuarter(game, random);
  return game;
}

/** Draws the quarter's event. One-off choices start empty; the framework, marketing and people programme carry on. */
function openQuarter(game: Game, random: () => number): void {
  game.event = Math.min(EVENTS.length - 1, Math.floor(random() * EVENTS.length));
  EVENTS[game.event].onStart?.(game.company);
  game.decisions = { ...game.decisions, investments: [], funding: 'none', restoration: false };
}

/** Real progress on emissions and nature, 0 to 100. */
export function sustainabilityProof(c: Company): number {
  return clamp(20 + (100 - c.emissions) * 1.2 + (c.biodiversity - 40) * 0.8, 0, 100);
}

/** How far the company's reports can be trusted, 0 to 0.95. */
export function credibility(framework: FrameworkId, owned: Company['owned']): number {
  return Math.min(0.95, FRAMEWORKS[framework].credibility + (owned.ana ? 0.15 : 0) + (owned.iot ? 0.1 : 0));
}

/** Bold claims hold up from here: proof + 20 × credibility. */
export const CLAIMS_NEED = 60;
export function claimStrength(c: Company, framework: FrameworkId): number {
  return sustainabilityProof(c) + 20 * credibility(framework, c.owned);
}

/** Whether an investment can be chosen: not owned, and what it needs is owned or chosen too. */
export function canInvest(id: InvestmentId, c: Company, chosen: InvestmentId[]): boolean {
  return !c.owned[id] && (INVESTMENTS[id].needs || []).every((n) => c.owned[n] || chosen.includes(n));
}

/** Chooses or drops an investment; dropping one also drops what depended on it. */
export function toggleInvestment(id: InvestmentId, c: Company, chosen: InvestmentId[]): InvestmentId[] {
  if (!chosen.includes(id)) return canInvest(id, c, chosen) ? [...chosen, id] : chosen;
  const rest = chosen.filter((x) => x !== id);
  return rest.filter((x) => canInvest(x, c, rest));
}

const money = (x: number) => `$${x.toFixed(1).replace(/\.0$/, '')}M`;

/** Closes the quarter: applies the decisions, values the company, and opens the next quarter (or ends the game). */
export function closeQuarter(before: Game, random: () => number = Math.random): Game {
  if (before.over) return before;
  const game: Game = JSON.parse(JSON.stringify(before));
  const c = game.company;
  const d = game.decisions;
  const fx = EVENTS[game.event].effects;
  const framework = FRAMEWORKS[d.framework];
  const marketing = MARKETING[d.marketing];
  const people = PEOPLE.find((p) => p.cost === d.people) || PEOPLE[0];
  const log: string[] = [];
  game.previous = JSON.parse(JSON.stringify(c));

  // Projects. Teams that aren't engaged deliver only part of the benefit.
  const delivery = 0.6 + (0.4 * c.engagement) / 100;
  let capex = 0;
  for (const id of INVESTMENT_IDS) {
    if (!d.investments.includes(id) || !canInvest(id, c, d.investments)) continue;
    capex += INVESTMENTS[id].cost;
    log.push(`Invested in ${INVESTMENTS[id].name} (${money(INVESTMENTS[id].cost)}).`);
    if (id === 'iot') c.emissions *= 1 - 0.05 * delivery;
    if (id === 'ai') c.emissions *= 1 - 0.07 * delivery;
    if (id === 'sol') c.emissions *= 1 - 0.15 * delivery;
    if (id === 'gis') c.biodiversity += 3;
  }
  for (const id of d.investments) c.owned[id] = true;

  // Funding.
  const trust = credibility(d.framework, c.owned);
  let funding = 0;
  if (d.funding === 'bond') {
    if (d.framework !== 'none' && trust >= 0.3) {
      funding = 25;
      c.debt += 25;
      c.reputation += 2;
      log.push('Green bond sold: $25M raised, and reputation up.');
    } else {
      log.push('Green bond turned down: investors want a credible reporting framework first.');
    }
  } else if (d.funding === 'equity') {
    funding = 25;
    c.shares += 25 / c.price;
    log.push("Shares issued: $25M raised, and today's shareholders own a smaller part.");
  } else if (d.funding === 'repay') {
    const pay = Math.min(REPAYMENT, c.debt);
    if (c.cash >= pay && pay > 0) {
      funding = -pay;
      c.debt -= pay;
      log.push(`Repaid ${money(pay)} of debt.`);
    } else {
      log.push(pay > 0 ? 'Not enough cash to repay debt.' : 'There was no debt left to repay.');
    }
  }

  // Nature and people.
  c.biodiversity += (d.restoration ? 4 * (c.owned.gis ? 1.5 : 1) * delivery : 0) - 0.6 + (c.owned.gis ? 0.3 : 0);
  c.engagement += people.engagement;
  const proof = sustainabilityProof(c);

  // Marketing.
  let reputation = 0;
  if (d.marketing === 'bold') {
    if (proof + 20 * trust < CLAIMS_NEED) {
      reputation = -12 - (fx.scrutiny ? 6 : 0);
      c.engagement -= 6;
      c.salience += 2;
      log.push(`Greenwashing exposed: your claims went further than your proof. Reputation ${reputation}.`.replace('-', '−'));
    } else {
      reputation = marketing.reputation;
      c.salience += marketing.salience;
      log.push('Your bold claims held up. More people know you, and trust you.');
    }
  } else {
    c.salience += marketing.salience;
    reputation = marketing.reputation;
    if (d.marketing === 'purpose') {
      if (proof < 35) {
        reputation = 0;
        log.push('Purpose-led marketing had little real progress to show, so trust did not move.');
      } else {
        c.engagement += 1;
      }
    }
  }
  c.salience -= 2;

  let fine = 0;
  if (fx.mandate && d.framework === 'none') {
    fine = 3;
    reputation -= 6;
    log.push('No sustainability report when one was required: fined $3M, and trust dented.');
  }
  c.reputation += reputation + (trust * 3 - 1) + (proof - 50) * 0.03;

  // Sales.
  let growth = 0.015 + (fx.growth || 0) + marketing.growth + 0.0006 * (c.salience - 50) + 0.0004 * (c.reputation - 50);
  if (fx.boom && d.marketing === 'purpose') growth += 0.01;
  growth = clamp(growth, -0.06, 0.08);
  c.revenue *= 1 + growth;
  if (growth > 0) c.emissions *= 1 + 0.4 * growth;

  // Costs and profit.
  const carbon = c.emissions * c.carbonPrice;
  const runningCosts = 0.72 * (c.owned.ai ? 0.97 : 1) * (1 - 0.0008 * (c.engagement - 60));
  const costs = c.revenue * runningCosts + marketing.cost + framework.cost + d.people + (d.restoration ? RESTORATION_COST : 0)
    + carbon + (fx.cost || 0) + fine;
  let ebitda = c.revenue - costs;
  if (ebitda < 0.1 * c.revenue) {
    ebitda = 0.1 * c.revenue;
    game.guardrails++;
    c.engagement -= 4;
    log.push('The Board stepped in: it froze spending to protect a 10% EBITDA margin. Engagement fell, and it costs you 3 points at the end.');
  }
  const interest = c.debt * Math.max(0.012, 0.026 - 0.0002 * c.reputation);
  const tax = 0.2 * Math.max(0, ebitda - 4 - interest);
  c.cash += ebitda - capex - interest - tax + funding;
  if (c.cash < 5) {
    const drawn = 5 - c.cash;
    c.debt += drawn;
    c.cash = 5;
    c.reputation -= 2;
    log.push(`Cash ran short: ${money(drawn)} borrowed on the emergency credit line.`);
  }
  c.ebitda = ebitda;
  c.reputation = clamp(c.reputation, 0, 100);
  c.salience = clamp(c.salience, 0, 100);
  c.biodiversity = clamp(c.biodiversity, 0, 100);
  c.engagement = clamp(c.engagement, 20, 100);
  c.emissions = Math.max(20, c.emissions);

  // What investors pay: a multiple of yearly EBITDA, less net debt. The price moves half way there each quarter.
  const netDebt = c.debt - c.cash;
  const multiple = 7 + c.reputation * 0.04 + c.salience * 0.01 + sustainabilityProof(c) * 0.03 + trust * 1.5 + (fx.multiple || 0)
    - Math.max(0, netDebt / (4 * ebitda) - 2.5) * 0.8;
  const target = Math.max(0.5, (4 * ebitda * multiple - netDebt) / c.shares);
  c.price = Math.max(0.5, 0.5 * c.price + 0.5 * target);
  game.priceHistory.push(c.price);

  log.unshift(`Revenue ${money(c.revenue)}. EBITDA ${money(ebitda)} (a ${((100 * ebitda) / c.revenue).toFixed(0)}% margin). Carbon cost ${money(carbon)}.`);
  game.log = log;
  if (game.quarter >= QUARTERS) {
    game.over = true;
  } else {
    game.quarter++;
    openQuarter(game, random);
  }
  return game;
}

export type Pillar = 'economics' | 'marketing' | 'sustainability' | 'people';
export type Grade = 'A' | 'B' | 'C' | 'D';
export interface Scorecard {
  pillars: Record<Pillar, number>;
  penalty: number;
  total: number;
  grade: Grade;
  weakest: Pillar;
}

/**
 * The lowest total for each grade. The original had 80 / 65 / 50, but with
 * its rules even perfect play stops at about 75 to 80, so nobody could get an A.
 */
export const GRADE_FROM: Record<Exclude<Grade, 'D'>, number> = { A: 70, B: 58, C: 45 };

/** Four pillars of 25 points, less 3 for each time the Board stepped in. */
export function scorecard(game: Game): Scorecard {
  const c = game.company;
  const margin = c.ebitda / c.revenue;
  const leverage = (c.debt - c.cash) / (4 * c.ebitda);
  const pillars: Record<Pillar, number> = {
    economics: 10 * clamp(margin / 0.25) + 10 * clamp((c.price / START_PRICE - 0.8) / 0.8) + 5 * clamp(1 - (leverage - 1) / 2),
    marketing: 15 * clamp(c.reputation / 100) + 10 * clamp(c.salience / 100),
    sustainability: 15 * clamp((100 - c.emissions) / 40) + 10 * clamp((c.biodiversity - 40) / 40),
    people: 25 * clamp((c.engagement - 30) / 60)
  };
  const penalty = game.guardrails * 3;
  const total = Math.max(0, pillars.economics + pillars.marketing + pillars.sustainability + pillars.people - penalty);
  const grade: Grade = total >= GRADE_FROM.A ? 'A' : total >= GRADE_FROM.B ? 'B' : total >= GRADE_FROM.C ? 'C' : 'D';
  const weakest = (Object.keys(pillars) as Pillar[]).reduce((low, p) => (pillars[p] < pillars[low] ? p : low));
  return { pillars, penalty, total, grade, weakest };
}
