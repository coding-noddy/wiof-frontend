import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AppCommonModule } from '../../app-common.module';
import { CertificateViewComponent } from '../../components/certificate-view/certificate-view.component';
import { CertificatePage } from './certificate.page';

/** /certificate (check an ID) and /certificate/:id (view and verify one). */
@NgModule({
  imports: [
    AppCommonModule,
    FormsModule,
    CertificateViewComponent,
    RouterModule.forChild([
      { path: '', component: CertificatePage },
      { path: ':id', component: CertificatePage }
    ])
  ],
  declarations: [CertificatePage]
})
export class CertificatePageModule {}
