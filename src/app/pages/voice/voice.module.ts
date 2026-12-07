import { NgModule } from '@angular/core';
import { AppCommonModule } from 'src/app/app-common.module';
import { VoiceCardComponent } from './voice-card.component';
import { VoiceItemPage } from './voice-item.page';
import { VoiceLikeButtonComponent } from './voice-like-button.component';
import { VoicePageRoutingModule } from './voice-routing.module';
import { VoicePage } from './voice.page';

/** WIOF Voice (9.1.0): the list at /voice and each item at /voice/{id}. */
@NgModule({
  imports: [AppCommonModule, VoicePageRoutingModule],
  declarations: [VoicePage, VoiceItemPage, VoiceLikeButtonComponent, VoiceCardComponent]
})
export class VoicePageModule {}
