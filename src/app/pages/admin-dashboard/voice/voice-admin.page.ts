import { Component, OnDestroy, OnInit } from '@angular/core';
import { newsVideoFrom } from 'src/app/models/NewsVideo';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { UI_MESSAGES } from 'src/app/app.constants';
import { JOURNEY_ELEMENTS } from 'src/app/models/Journey';
import {
  VOICE_LIMITS,
  VOICE_TYPE_LABELS,
  VoiceItem,
  closingDay,
  emptyVoiceItem,
  isEmailAddress,
  isVoiceClosed,
  isWebLink,
  linkHost,
  voicePublishedDate,
  voiceProblems
} from 'src/app/models/VoiceItem';
import { LinkPreview, VoiceService } from 'src/app/services/voice.service';
import { UiUtilService } from 'src/app/util/UiUtilService';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/**
 * Admin → Voice (9.1.0, docs/VOICE_PROPOSAL.md): a list plus one add/edit
 * form, as Admin → Workshops. Save as a draft, open it at /voice/{id} to
 * check it (admins can read drafts), then publish. Publishing a petition
 * needs the checklist ticked first.
 */
@Component({
  selector: 'app-voice-admin',
  templateUrl: './voice-admin.page.html',
  styleUrls: ['./voice-admin.page.scss'],
  standalone: false
})
export class VoiceAdminPage implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  readonly limits = VOICE_LIMITS;
  readonly elements = JOURNEY_ELEMENTS;

  isLoading = true;
  loadError = false;
  items: VoiceItem[] = [];
  likes: Record<string, number> = {};

  /** The item being added or edited; null when the form is closed. */
  editing: VoiceItem | null = null;
  imageFile: File | null = null;
  imagePreview: string | null = null;
  removeImage = false;
  /** The petition checklist, ticked for this edit (not stored). */
  petitionChecked = false;
  saving = false;

  /** "Fill from link". */
  fillUrl = '';
  filling = false;
  fillMessage = '';
  fillError = '';
  /** An image the page has, shown for reference only (rights unknown). */
  foundImage = '';

  constructor(private voice: VoiceService, private uiUtil: UiUtilService) {}

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.loadError = false;
    forkJoin([this.voice.getAllItems(), this.voice.getLikeCounts()]).pipe(takeUntil(this.destroy$)).subscribe({
      next: ([items, likes]) => {
        this.items = items;
        this.likes = likes;
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
        this.loadError = true;
      }
    });
  }

  typeLabel(item: VoiceItem): string {
    return VOICE_TYPE_LABELS[item.type];
  }

  statusOf(item: VoiceItem): 'live' | 'draft' | 'closed' {
    if (!item.published) return 'draft';
    return isVoiceClosed(item) ? 'closed' : 'live';
  }

  statusLabel(item: VoiceItem): string {
    return { live: 'On the website', draft: 'Draft', closed: 'Closed — under Closed on the website' }[this.statusOf(item)];
  }

  publishedOn(item: VoiceItem): Date | null {
    return voicePublishedDate(item);
  }

  closesOn(item: VoiceItem): Date | null {
    return closingDay(item);
  }

  startAdd(): void {
    this.openForm(emptyVoiceItem());
  }

  startEdit(item: VoiceItem): void {
    this.openForm({ ...emptyVoiceItem(), ...item });
  }

  private openForm(item: VoiceItem): void {
    this.editing = item;
    this.imageFile = null;
    this.imagePreview = item.imageUrl || null;
    this.removeImage = false;
    this.petitionChecked = false;
    this.fillUrl = this.fillMessage = this.fillError = this.foundImage = '';
    setTimeout(() => document.getElementById('voice-form')?.scrollIntoView({ behavior: 'smooth' }));
  }

  /**
   * Reads the link's preview data and fills the fields that are still empty
   * (never overwrites what the admin wrote). The link becomes the source.
   */
  async fillFromLink(): Promise<void> {
    const item = this.editing;
    const url = this.fillUrl.trim();
    if (!item || this.filling) return;
    this.fillMessage = this.fillError = this.foundImage = '';
    if (!isWebLink(url)) {
      this.fillError = 'Paste the full link, starting with https://.';
      return;
    }
    this.filling = true;
    try {
      const found: LinkPreview = await this.voice.previewLink(url);
      const filled: string[] = [];
      const fill = (field: 'title' | 'summary' | 'sourceName' | 'sourceUrl', value: string, label: string) => {
        if (value && !item[field].trim()) {
          item[field] = value;
          filled.push(label);
        }
      };
      fill('title', found.title, 'title');
      fill('summary', found.summary, 'summary');
      fill('sourceName', found.siteName, 'source name');
      fill('sourceUrl', found.url || url, 'source link');
      this.foundImage = found.imageUrl;
      if (found.notRead) {
        this.fillMessage = `${found.notRead} posts can't be read automatically, so write the title and summary yourself.`
          + (filled.length ? ` Filled: ${filled.join(', ')}.` : '');
      } else {
        this.fillMessage = filled.length
          ? `Filled: ${filled.join(', ')}. Check and edit before saving.`
          : 'Nothing to fill: those fields already have text.';
      }
    } catch (error: any) {
      this.fillError = error?.message && error?.code === 'functions/invalid-argument'
        ? error.message
        : "Couldn't read that link. Fill the fields in yourself.";
    } finally {
      this.filling = false;
    }
  }

  cancelEdit(): void {
    this.editing = null;
    this.imageFile = null;
    this.imagePreview = null;
    this.removeImage = false;
  }

  /** A petition signs through a link unless email is chosen. */
  setType(type: VoiceItem['type']): void {
    if (!this.editing) return;
    this.editing.type = type;
    if (type === 'petition' && !this.editing.actionKind) this.editing.actionKind = 'link';
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > MAX_IMAGE_BYTES) {
      this.uiUtil.presentToast('Please choose an image under 10 MB.', 'error');
      input.value = '';
      return;
    }
    this.imageFile = file;
    this.removeImage = false;
    const reader = new FileReader();
    reader.onload = () => (this.imagePreview = reader.result as string);
    reader.readAsDataURL(file);
  }

  clearImage(): void {
    this.imageFile = null;
    this.imagePreview = null;
    this.removeImage = !!this.editing?.imageName;
  }

  get problems(): string[] {
    return this.editing ? voiceProblems(this.editing) : [];
  }

  get sourceLinkInvalid(): boolean {
    return !!this.editing?.sourceUrl.trim() && !isWebLink(this.editing.sourceUrl);
  }

  get videoLinkInvalid(): boolean {
    return !!(this.editing?.videoLink || '').trim() && !newsVideoFrom(this.editing.videoLink);
  }

  get actionLinkInvalid(): boolean {
    return !!this.editing?.actionUrl.trim() && !isWebLink(this.editing.actionUrl);
  }

  get emailInvalid(): boolean {
    return !!this.editing?.emailTo.trim() && !isEmailAddress(this.editing.emailTo);
  }

  host(url: string): string {
    return linkHost(url);
  }

  /** A petition is published only with the checklist ticked. */
  get needsChecklist(): boolean {
    return !!this.editing && this.editing.type === 'petition' && this.editing.published && !this.petitionChecked;
  }

  get canSave(): boolean {
    return !!this.editing && !this.saving && this.problems.length === 0 && !this.needsChecklist;
  }

  save(): void {
    if (!this.canSave || !this.editing) return;
    this.saving = true;
    const isNew = !this.editing.id;
    const published = this.editing.published;
    this.voice
      .saveItem(this.editing, this.imageFile || undefined, this.removeImage)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.saving = false;
          this.uiUtil.presentToast(published ? 'Saved and published' : isNew ? 'Saved as a draft' : 'Saved', 'success');
          this.cancelEdit();
          this.loadData();
        },
        error: () => {
          this.saving = false;
          this.uiUtil.presentToast("Couldn't save. Please try again.", 'error');
        }
      });
  }

  confirmDelete(item: VoiceItem): void {
    this.uiUtil.presentAlert(
      UI_MESSAGES.CONFIRM_HEADER,
      `Delete "${item.title}"? Its image is deleted too, and shared links stop working. To only hide it, edit it and untick "Show on the website". This can't be undone.`,
      [
        {
          text: UI_MESSAGES.CONFIRM_DELETE_PRIMARY_CTA,
          handler: () => {
            this.voice.deleteItem(item).pipe(takeUntil(this.destroy$)).subscribe({
              next: () => {
                this.uiUtil.presentToast('Deleted', 'success');
                if (this.editing?.id === item.id) this.cancelEdit();
                this.loadData();
              },
              error: () => this.uiUtil.presentToast("Couldn't delete. Please try again.", 'error')
            });
          }
        },
        { text: UI_MESSAGES.CONFIRM_DELETE_SECONDARY_CTA, role: 'cancel' }
      ]
    );
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
