import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AppCommonModule } from 'src/app/app-common.module';
import { BuddyPage } from './buddy.page';

const routes: Routes = [
  { path: '', component: BuddyPage },
  { path: ':slug', component: BuddyPage }
];

/** WIOF Buddy: /buddy (what it is, or straight to yours) and /buddy/:slug. */
@NgModule({
  imports: [AppCommonModule, RouterModule.forChild(routes)],
  declarations: [BuddyPage]
})
export class BuddyPageModule {}
