import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';
import { VoiceAdminPageRoutingModule } from './voice-admin-routing.module';
import { VoiceAdminPage } from './voice-admin.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    RouterModule,
    VoiceAdminPageRoutingModule
  ],
  declarations: [VoiceAdminPage]
})
export class VoiceAdminPageModule {}
