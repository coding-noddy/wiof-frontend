import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';
import { CertificateViewComponent } from 'src/app/components/certificate-view/certificate-view.component';
import { CertificatesAdminPage } from './certificates-admin.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    CertificateViewComponent,
    RouterModule.forChild([{ path: '', component: CertificatesAdminPage }])
  ],
  declarations: [CertificatesAdminPage]
})
export class CertificatesAdminPageModule {}
