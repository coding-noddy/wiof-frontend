import { Component, Input, ViewEncapsulation } from '@angular/core';

/**
 * The hero band of the hub pages (Voice, Take Action, ClimatEnlighten): Teal,
 * with the five element patterns, a breadcrumb and an eyebrow. The page
 * projects its headline and the rest, using these classes:
 *
 *   <app-page-hero crumb="Voice" eyebrow="Speak up for the planet">
 *     <h1 class="page-hero-title">Know it. <span class="page-hero-highlight">Speak up.</span></h1>
 *     <p class="page-hero-intro">…</p>
 *     <ul class="page-hero-stats"><li><strong>3</strong> open</li></ul>
 *     <div heroAside>…</div>   (optional, beside the text on wide screens)
 *   </app-page-hero>
 *
 * Brand: Warm White text on --wiof-teal-fill (4.96:1). Marigold on Teal is
 * 3.2:1, so it is for the large headline highlight and decoration only, never
 * small text. Not encapsulated so the projected classes are styled here once.
 */
@Component({
  selector: 'app-page-hero',
  templateUrl: './page-hero.component.html',
  styleUrls: ['./page-hero.component.scss'],
  encapsulation: ViewEncapsulation.None,
  standalone: false
})
export class PageHeroComponent {
  /** The current page's name in the breadcrumb (Home / {crumb}). */
  @Input() crumb = '';
  /** The short line above the headline. */
  @Input() eyebrow = '';
}
