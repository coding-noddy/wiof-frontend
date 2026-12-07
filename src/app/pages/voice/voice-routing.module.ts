import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { VoiceItemPage } from './voice-item.page';
import { VoicePage } from './voice.page';

const routes: Routes = [
  { path: '', component: VoicePage },
  { path: ':id', component: VoiceItemPage }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class VoicePageRoutingModule {}
