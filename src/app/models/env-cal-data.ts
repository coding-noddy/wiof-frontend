import { Observable } from 'rxjs';
import { RelatedRef } from './RelatedContent';

export class EnvDay {
  id: string;
  month: number;
  day: string;
  occasion: string;
  imageName: string;
  image: Observable<String>;
  description: string;
  showMoreLink: string;
  category: string;
  // Explore next links (see RelatedContent.ts).
  relatedContent?: RelatedRef[];
  relatedKeys?: string[];
  // "Today on WIOF" fact (8.8.0): one short fact, its source once reviewed,
  // and whether an admin has checked it ('draft' until then).
  fact?: string | null;
  factSource?: string | null;
  factStatus?: 'draft' | 'reviewed' | null;
  // A day that moves each year (9.12.0), e.g. World Pangolin Day, the third
  // Saturday of February: weekday 0 (Sunday) to 6, nth 1-4 or -1 for the last.
  // `day` then holds one year's date, kept as a fallback.
  moves?: { weekday: number; nth: number } | null;

  constructor(id, day, month, occasion, imageName, description, showMoreLink) {
    this.id = id;
    this.day = day;
    this.month = month;
    this.occasion = occasion;
    this.imageName = imageName;
    this.description = description;
    this.showMoreLink = showMoreLink;
  }
}
