import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AppCommonModule } from '../../app-common.module';
import { UnsubscribePage } from './unsubscribe.page';

/** /unsubscribe: the link in newsletter emails. */
@NgModule({
  imports: [CommonModule, IonicModule, AppCommonModule, RouterModule.forChild([{ path: '', component: UnsubscribePage }])],
  declarations: [UnsubscribePage]
})
export class UnsubscribePageModule {}
