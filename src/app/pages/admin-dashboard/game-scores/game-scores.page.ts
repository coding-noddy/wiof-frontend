import { Component, OnInit } from '@angular/core';
import { ExcelGeneratorService } from 'src/app/services/excel-generator.service';
import { GameScore, GameScoresService } from 'src/app/services/game-scores.service';

const LIMIT = 1000;

/** Admin → ClimaLens scores: who finished the game, and how they did. */
@Component({
  selector: 'app-game-scores',
  templateUrl: './game-scores.page.html',
  styleUrls: ['./game-scores.page.scss'],
  standalone: false
})
export class GameScoresPage implements OnInit {
  readonly limit = LIMIT;
  scores: GameScore[] = [];
  players = 0;
  average = 0;
  state: 'loading' | 'ready' | 'error' = 'loading';

  constructor(private gameScores: GameScoresService, private excel: ExcelGeneratorService) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.state = 'loading';
    this.gameScores.recent(LIMIT).subscribe({
      next: (scores) => {
        this.scores = scores;
        this.players = new Set(scores.map((s) => s.userId)).size;
        this.average = scores.length ? scores.reduce((sum, s) => sum + s.total, 0) / scores.length : 0;
        this.state = 'ready';
      },
      error: () => (this.state = 'error')
    });
  }

  export(): void {
    this.excel.exportAsExcelFile(
      this.scores.map((s) => ({
        Name: s.name,
        Email: s.email,
        Played: s.playedAt.toDate(),
        Grade: s.grade,
        Score: s.total,
        Economics: s.economics,
        Marketing: s.marketing,
        Sustainability: s.sustainability,
        People: s.people,
        'Board stepped in': s.guardrails
      })),
      'wiof_climalens_scores'
    );
  }
}
