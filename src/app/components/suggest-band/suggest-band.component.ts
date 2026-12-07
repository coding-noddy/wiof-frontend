import { Component, Input } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { FeedbackDialogComponent } from 'src/app/components/feedback-dialog/feedback-dialog.component';

/**
 * The closing band of the hub pages (Voice, Take Action): a Teal panel with
 * the five element patterns, a question and the page's one Marigold button,
 * which opens the site's Share feedback form.
 */
@Component({
  selector: 'app-suggest-band',
  templateUrl: './suggest-band.component.html',
  styleUrls: ['./suggest-band.component.scss'],
  standalone: false
})
export class SuggestBandComponent {
  @Input() heading = '';
  @Input() text = '';
  @Input() button = 'Suggest something';

  constructor(private modalCtrl: ModalController) {}

  suggest(event: MouseEvent): void {
    void FeedbackDialogComponent.present(this.modalCtrl, event);
  }
}
