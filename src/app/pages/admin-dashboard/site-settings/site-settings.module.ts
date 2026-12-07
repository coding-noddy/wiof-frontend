import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';
import { SiteSettingsPageRoutingModule } from './site-settings-routing.module';
import { SiteSettingsPage } from './site-settings.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    RouterModule,
    SiteSettingsPageRoutingModule
  ],
  declarations: [SiteSettingsPage]
})
export class SiteSettingsPageModule {}
