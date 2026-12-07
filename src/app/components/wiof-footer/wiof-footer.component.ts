import { Component, OnInit } from '@angular/core';
import { environment } from 'src/environments/environment';
import { ModalController } from '@ionic/angular';
import { Observable } from 'rxjs';
import { SiteSettingsService } from 'src/app/services/site-settings.service';
import { SubscribePanelService } from 'src/app/services/subscribe-panel.service';
import { FeedbackDialogComponent } from 'src/app/components/feedback-dialog/feedback-dialog.component';
// Only `version`: a named import lets the build leave out the rest of
// package.json (dependency names and versions) instead of shipping it.
import { version as packageVersion } from '../../../../package.json';


@Component({
    selector: 'app-wiof-footer',
    templateUrl: './wiof-footer.component.html',
    styleUrls: ['./wiof-footer.component.scss'],
    standalone: false
})
export class WiofFooterComponent implements OnInit {
  currentYear = new Date().getFullYear();
  appVersion: string = packageVersion;
  envLabel = environment.production ? 'prod' : 'staging';
  // The tree mark alone (the favicon): the full logo's lettering was unreadable at 34px.
  wiofLogo = 'assets/icon/favicon.png';
  /** Voice shows here only while it's in the menu (Admin → Site settings). */
  voiceMenu$: Observable<boolean>;

  // Moved here from the old floating app-social-share sidebar (removed
  // sitewide — a position:fixed/absolute rail with a hardcoded vertical
  // offset had no safe universal position across every page's differently-
  // shaped hero, and kept overlapping headline/body text). The footer is
  // normal document flow, so it can never overlap page content.
  facebookLink = 'https://www.facebook.com/100071449783619/';
  linkedinLink = 'https://www.linkedin.com/company/world-is-one-family?originalSubdomain=in';
  instagramLink = 'https://www.instagram.com/wiof_social';
  whatsappShareLink = `https://api.whatsapp.com/send?text=${encodeURIComponent(
    "Checkout this amazing website Worldisonefamily.com..!! " + window.location.href
  )}`;

  constructor(
    private subscribePanel: SubscribePanelService,
    private modalCtrl: ModalController,
    siteSettings: SiteSettingsService
  ) {
    this.voiceMenu$ = siteSettings.voiceMenuEnabled$;
  }

  ngOnInit() {}

  openNewsletter(): void {
    this.subscribePanel.open();
  }

  openFeedback(event?: MouseEvent): void {
    FeedbackDialogComponent.present(this.modalCtrl, event);
  }
}
