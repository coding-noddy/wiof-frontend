import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AppCommonModule } from '../../app-common.module';
import { DeleteAccountPage } from './delete-account.page';

@NgModule({
  imports: [CommonModule, IonicModule, AppCommonModule, RouterModule.forChild([{ path: '', component: DeleteAccountPage }])],
  declarations: [DeleteAccountPage]
})
export class DeleteAccountPageModule {}
