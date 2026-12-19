# ClimaLens, the strategy game

`/climatenlighten/climalens`, linked from a "Play and learn" card on the ClimatEnlighten page.
The player is the CEO of a listed mid-size manufacturer for eight quarters and balances four pillars:
economics, marketing, sustainability and people.

The game and its numbers are the founder's (`ClimaLens.html`, 19 December 2026). It's rebuilt as a page of the
site because the site's security policy (CSP) blocks scripts written inside an HTML file.

| File | What it holds |
|---|---|
| `src/app/pages/climalens/climalens-engine.ts` | Every rule and number. No page code. |
| `src/app/pages/climalens/climalens.page.*` | The screens. |
| `src/app/pages/climalens/climalens.spec.ts` | Tests of both. |
| `src/assets/climalens/scene.svg` | The founder's illustration. |

A game in progress is kept in the tab (`sessionStorage`), so a reload doesn't lose it.

## Scores (9.20.0)

Only finished games are recorded, in `game_scores/{uid}_{id}` (`game-scores.service.ts`): name, email, score, grade,
points per pillar, when it was played. Admins see them in Admin → ClimaLens scores.

- **Signed in:** saved at once. If the connection fails, it's tried again at the next visit, for that account only.
- **Signed out:** kept in that browser for 30 days (`localStorage`, the last 20 games) and saved to the next account that
  signs in there. On a shared device that may be someone else. Games of people who never sign in stay unknown.
- The game runs in the browser, so a determined person could send a made-up score. Good for seeing who plays; before
  giving prizes, the score would have to be worked out on the server.
- Deleted with the account (`functions/account-deletion.js`).

## Same as the original

20,000 random games were played through the original code and this one with the same luck: every number matched.

## What differs

**Rules**
- Grades are A from 70, B from 58 and C from 45 (they were 80 / 65 / 50). With the original rules, even perfect
  play stops at about 75 to 80, so nobody could get an A.
- Unselecting IoT or Analytics also unselects the AI engine that needs them. Before, AI could be bought without them.
- "Repay" never pays more than is owed, and says so when there isn't enough cash. Before, it silently did nothing.

**Screens**
- Arrows are coloured by whether a change is good: falling emissions and net debt are green. Net debt is compared
  with net debt (it was compared with total debt).
- Emissions are shown as a score from 100, so a rise no longer reads "−-11%".
- "Emissions −5%" and similar say "up to": the effect depends on how engaged the team is.

**Reporting facts, checked December 2026**
- ISSB: the TCFD was disbanded in October 2023 and its recommendations are part of IFRS S2. The SASB Standards support it.
- BRSR: required for India's top 1,000 listed companies. BRSR Core doesn't include biodiversity.
- CSRD / ESRS: since the 2026 "Omnibus" change, only for companies with more than 1,000 employees and more than
  €450M turnover.
- "Solar/wind PPA" with an upfront cost is now "On-site solar and wind". A PPA is a contract to buy power, not a
  purchase of equipment.
- The carbon event covers a tax or a carbon market, because India uses a market (CCTS), not a carbon tax.

These rules change. Check the texts in `FRAMEWORKS` once a year.

## Balance, for the founder to decide

Left as they are:
- Marketing rarely pays for itself. The best results come from spending little on it.
- Selling a green bond every quarter is nearly always the best funding choice.
- Doing everything at once triggers the Board and ends in a D. That may be the lesson intended.
