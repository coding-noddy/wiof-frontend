import { Component, OnInit } from '@angular/core';
import { BuddyStoryDraft, STORY_QUESTIONS, sourceLabel } from 'src/app/models/Buddy';
import { BuddyService } from 'src/app/services/buddy.service';
import { UiUtilService } from 'src/app/util/UiUtilService';

type Row = BuddyStoryDraft & { id: string };

/**
 * Admin → Buddy stories (docs/SPECIES_PROPOSAL.md §14): members' stories
 * about their buddies. Check each answer against its source (and that it is
 * in their own words, with nothing personal), then publish it, or send it
 * back with a note saying what to change. A published story can be taken
 * down again, with a note.
 */
@Component({
  selector: 'app-buddy-stories',
  templateUrl: './buddy-stories.page.html',
  styleUrls: ['./buddy-stories.page.scss'],
  standalone: false
})
export class BuddyStoriesPage implements OnInit {
  readonly questions = STORY_QUESTIONS;
  readonly sourceLabel = sourceLabel;

  rows: Row[] = [];
  loading = true;
  filter: 'submitted' | 'published' | 'returned' = 'submitted';
  notes: Record<string, string> = {};
  busy: string | null = null;

  constructor(private buddies: BuddyService, private uiUtil: UiUtilService) {}

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading = true;
    try {
      this.rows = await this.buddies.storiesForReview();
    } catch (err) {
      console.warn('Loading buddy stories failed:', err);
      void this.uiUtil.presentToast("Couldn't load the stories.", 'error');
    } finally {
      this.loading = false;
    }
  }

  get shown(): Row[] {
    return this.rows.filter((r) => r.status === this.filter);
  }

  count(status: Row['status']): number {
    return this.rows.filter((r) => r.status === status).length;
  }

  when(r: Row): string {
    const d = r.submittedAt?.toDate?.() || r.updatedAt?.toDate?.();
    return d ? d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  }

  async review(r: Row, action: 'publish' | 'return' | 'unpublish'): Promise<void> {
    const note = (this.notes[r.id] || '').trim();
    if (action !== 'publish' && !note) {
      void this.uiUtil.presentToast('Write a note for the member first: what should they change?', 'error');
      return;
    }
    this.busy = r.id;
    try {
      await this.buddies.reviewStory(r.id, action, note);
      void this.uiUtil.presentToast(action === 'publish' ? 'Published on the buddy page.' : action === 'return' ? 'Sent back with your note.' : 'Taken down, and the member has your note.', 'success');
      this.notes[r.id] = '';
      await this.load();
    } catch (err: any) {
      void this.uiUtil.presentToast(err?.message || 'That didn\'t work. Please try again.', 'error');
    } finally {
      this.busy = null;
    }
  }
}
