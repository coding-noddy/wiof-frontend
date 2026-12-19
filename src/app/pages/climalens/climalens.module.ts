import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AppCommonModule } from 'src/app/app-common.module';
import { ClimalensPage } from './climalens.page';

@NgModule({
  declarations: [ClimalensPage],
  imports: [CommonModule, IonicModule, AppCommonModule, RouterModule.forChild([{ path: '', component: ClimalensPage }])]
})
export class ClimalensPageModule {}
