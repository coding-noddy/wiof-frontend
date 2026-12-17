import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { AppCommonModule } from '../../app-common.module';
import { CertificateViewComponent } from '../../components/certificate-view/certificate-view.component';
import { MyCertificatesPage } from './my-certificates.page';

@NgModule({
  imports: [AppCommonModule, CertificateViewComponent, RouterModule.forChild([{ path: '', component: MyCertificatesPage }])],
  declarations: [MyCertificatesPage]
})
export class MyCertificatesPageModule {}
