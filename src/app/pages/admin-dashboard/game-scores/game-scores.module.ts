import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { GameScoresPage } from './game-scores.page';

@NgModule({
  imports: [CommonModule, IonicModule, RouterModule.forChild([{ path: '', component: GameScoresPage }])],
  declarations: [GameScoresPage]
})
export class GameScoresPageModule {}
