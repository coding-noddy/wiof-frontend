import { Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { Subscription, combineLatest, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import {
  BuddySpecies, BuddyStoryDraft, BuddyStoryPublic, STORY_MAX, STORY_MIN, STORY_QUESTIONS, StoryAnswers, StoryQuestion,
  emptyStoryAnswers, sourceLabel, storyByline, storyProblems
} from 'src/app/models/Buddy';
import { BuddyService } from 'src/app/services/buddy.service';
import { UiUtilService } from 'src/app/util/UiUtilService';
import { shareLink } from 'src/app/util/share-link';

/**
 * Buddy stories on a buddy's page (docs/SPECIES_PROPOSAL.md §14).
 *
 * Everyone sees the published story, if there is one: four short answers,
 * each with its source, and who researched it (a first name, only for
 * members who said they are 18 or older; otherwise "a WIOF member").
 *
 * The buddy's own member also gets the research task: write the four
 * answers in their own words with a link for each, save a draft, and send
 * it to WIOF. WIOF checks it, then publishes it or sends it back with a
 * note. All writes go through the server (saveBuddyStory).
 */
@Component({
  selector: 'app-buddy-story',
  templateUrl: './buddy-story.component.html',
  styleUrls: ['./buddy-story.component.scss'],
  standalone: false
})
export class BuddyStoryComponent implements OnChanges, OnDestroy {
  @Input() species!: BuddySpecies;
  /** The visitor is this buddy's member. */
  @Input() mine = false;

  readonly questions = STORY_QUESTIONS;
  readonly min = STORY_MIN;
  readonly max = STORY_MAX;
  readonly sourceLabel = sourceLabel;
  readonly byline = storyByline;

  published: BuddyStoryPublic | null = null;
  draft: BuddyStoryDraft | null = null;
  loaded = false;

  /** The form is open (writing or changing the story). */
  editing = false;
  answers: StoryAnswers = emptyStoryAnswers();
  adult = false;
  problems: Partial<Record<StoryQuestion, string>> = {};
  saving: 'draft' | 'send' | null = null;

  private sub?: Subscription;

  constructor(private buddies: BuddyService, private uiUtil: UiUtilService) {}

  /** The writer shares the published story (a link to it on the buddy's page). */
  async share(): Promise<void> {
    const name = this.species.commonName;
    await shareLink(
      {
        title: `The story of my WIOF Buddy, the ${name}`,
        text: `I researched my WIOF Buddy, the ${name}, and World is One Family published its story. Have a read:`,
        url: `${window.location.origin}/buddy/${this.species.slug}#my-story`
      },
      this.uiUtil
    );
  }

  ngOnChanges(): void {
    this.sub?.unsubscribe();
    if (!this.species) return;
    const draft$ = this.mine
      ? this.buddies.state.pipe(switchMap((s) => (s?.uid ? this.buddies.myStory(s.uid) : of(null))))
      : of(null);
    this.sub = combineLatest([this.buddies.publicStory(this.species.slug), draft$])
      .pipe(map(([published, draft]) => ({ published, draft })))
      .subscribe(({ published, draft }) => {
        this.published = published;
        const changed = JSON.stringify(draft) !== JSON.stringify(this.draft);
        this.draft = draft && draft.slug === this.species.slug ? draft : null;
        if (changed && !this.editing) this.fillForm();
        const first = !this.loaded;
        this.loaded = true;
        // From the buddy's "Shall we write my story?": open the form and go to it.
        if (first && typeof window !== 'undefined' && window.location.hash === '#my-story') {
          if (this.mine && this.status === 'none') this.editing = true;
          setTimeout(() => {
            const el = document.getElementById('my-story');
            el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            el?.focus({ preventScroll: true });
          }, 300);
        }
      });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  get status(): BuddyStoryDraft['status'] | 'none' {
    return this.draft?.status || 'none';
  }

  /** Show the form: no story yet and the member opened it, a draft, or one sent back. */
  get showForm(): boolean {
    return this.mine && (this.editing || this.status === 'draft' || this.status === 'returned');
  }

  start(): void {
    this.fillForm();
    this.editing = true;
  }

  length(q: StoryQuestion): number {
    return (this.answers[q].text || '').trim().length;
  }

  async save(send: boolean): Promise<void> {
    if (this.saving) return;
    this.problems = storyProblems(this.answers, send);
    if (Object.keys(this.problems).length) {
      void this.uiUtil.presentToast(send ? 'A few answers need a little more before WIOF can read them.' : 'Please fix the highlighted answers first.', 'error');
      return;
    }
    this.saving = send ? 'send' : 'draft';
    try {
      await this.buddies.saveStory(this.answers, this.adult, send);
      this.editing = false;
      void this.uiUtil.presentToast(send ? "Sent to WIOF. We'll check it and let it out into the world." : 'Saved. Come back to it any time.', 'success');
    } catch (err: any) {
      void this.uiUtil.presentToast(err?.message || "Couldn't save just now. Please try again.", 'error');
    } finally {
      this.saving = null;
    }
  }

  cancel(): void {
    this.editing = false;
    this.problems = {};
    this.fillForm();
  }

  private fillForm(): void {
    const base = emptyStoryAnswers();
    const from = this.draft?.answers;
    if (from) for (const q of STORY_QUESTIONS) base[q.key] = { text: from[q.key]?.text || '', source: from[q.key]?.source || '' };
    this.answers = base;
    this.adult = !!this.draft?.adult;
  }
}
