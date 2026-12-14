import { Component } from '@angular/core';
import { Observable, combineLatest, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, switchMap } from 'rxjs/operators';
import { BuddySpecies, BuddyStoryPublic, STORY_QUESTIONS, storyByline, storyOfTheWeek } from 'src/app/models/Buddy';
import { BuddyService } from 'src/app/services/buddy.service';

interface WeekStory {
  story: BuddyStoryPublic;
  species: BuddySpecies | null;
}

/**
 * Home: "Buddy story of the week" (docs/SPECIES_PROPOSAL.md §14). One story
 * members researched and WIOF published, the same for everyone all week.
 * Shown while WIOF Buddy is open (or to admins trying it), and only once
 * there is a published story.
 */
@Component({
  selector: 'app-buddy-story-week',
  templateUrl: './buddy-story-week.component.html',
  styleUrls: ['./buddy-story-week.component.scss'],
  standalone: false
})
export class BuddyStoryWeekComponent {
  readonly helpTitle = STORY_QUESTIONS.find((q) => q.key === 'help')!.title;
  readonly byline = storyByline;
  readonly week$: Observable<WeekStory | null>;

  constructor(private buddies: BuddyService) {
    const visible$ = combineLatest([buddies.open$, buddies.menu$]).pipe(
      map(([open, available]) => open || available),
      distinctUntilChanged()
    );
    this.week$ = visible$.pipe(
      switchMap((visible) => (visible ? buddies.publishedStories() : of([] as BuddyStoryPublic[]))),
      map((stories) => storyOfTheWeek(stories, new Date())),
      switchMap((story) =>
        story ? buddies.species(story.slug).pipe(map((species) => ({ story, species }))) : of(null)
      ),
      catchError(() => of(null))
    );
  }
}
