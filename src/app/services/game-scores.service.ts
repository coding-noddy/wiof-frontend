import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';
import { BehaviorSubject, Observable } from 'rxjs';
import { distinctUntilChanged, map } from 'rxjs/operators';
import { FIREBASE_COLLECTION } from '../app.constants';
import { AuthService } from './auth.service';

/** Finished games waiting for a sign-in, on this device only. */
export const PENDING_KEY = 'wiof_climalens_scores';
/** A finished game waits this long for its player to sign in. */
export const PENDING_DAYS = 30;
const PENDING_MAX = 20;

export interface GameResult {
  total: number;
  grade: 'A' | 'B' | 'C' | 'D';
  economics: number;
  marketing: number;
  sustainability: number;
  people: number;
  /** Times the Board stepped in. */
  guardrails: number;
}

interface PendingScore extends GameResult {
  id: string;
  finishedAt: number;
  /** Who was signed in when it finished, so nobody else on a shared device is given it. */
  uid: string | null;
}

/** game_scores/{uid}_{id}: written once by the player, read by admins. */
export interface GameScore extends GameResult {
  userId: string;
  email: string;
  name: string;
  game: 'climalens';
  playedAt: firebase.firestore.Timestamp;
  savedAt: firebase.firestore.Timestamp;
}

/**
 * ClimaLens scorecards (docs/CLIMALENS.md). Every finished game goes into a
 * short list on the device first. If someone is signed in it's saved to their
 * account at once; if not, at their next sign-in on this device.
 */
@Injectable({ providedIn: 'root' })
export class GameScoresService {
  private readonly lastSaved = new BehaviorSubject<string | null>(null);
  /** The id of the score saved most recently. */
  readonly lastSaved$ = this.lastSaved.asObservable();

  constructor(private db: AngularFirestore, private auth: AuthService) {}

  /** Called once, when the app starts: each sign-in saves what was waiting. */
  start(): void {
    this.auth.currentUser$
      .pipe(distinctUntilChanged((a, b) => a?.uid === b?.uid))
      .subscribe((user) => user && void this.save(user));
  }

  /** A game has finished. Returns the score's id. */
  record(result: GameResult, user: firebase.User | null): string {
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    this.write([...this.read(), { ...result, id, finishedAt: Date.now(), uid: user?.uid ?? null }]);
    if (user) void this.save(user);
    return id;
  }

  private async save(user: firebase.User): Promise<void> {
    const mine = this.read().filter((s) => !s.uid || s.uid === user.uid);
    await Promise.all(mine.map(async ({ id, finishedAt, uid, ...result }) => {
      try {
        await this.db.collection(FIREBASE_COLLECTION.GAME_SCORES).doc(`${user.uid}_${id}`).set({
          ...result,
          userId: user.uid,
          email: user.email || '',
          name: (user.displayName || '').slice(0, 200),
          game: 'climalens',
          playedAt: firebase.firestore.Timestamp.fromMillis(finishedAt),
          savedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        this.lastSaved.next(id);
      } catch (error) {
        // Refused means it's already saved (a score is written once only); anything else waits for the next sign-in or visit.
        if ((error as { code?: string })?.code !== 'permission-denied') return;
      }
      this.write(this.read().filter((s) => s.id !== id));
    }));
  }

  /** Admin: the most recent games. */
  recent(limit: number): Observable<GameScore[]> {
    return this.db
      .collection<GameScore>(FIREBASE_COLLECTION.GAME_SCORES, (ref) => ref.orderBy('savedAt', 'desc').limit(limit))
      .get()
      .pipe(map((snap) => snap.docs.map((d) => d.data())));
  }

  private read(): PendingScore[] {
    try {
      const list = JSON.parse(localStorage.getItem(PENDING_KEY) || '[]');
      const oldest = Date.now() - PENDING_DAYS * 86_400_000;
      return Array.isArray(list) ? list.filter((s) => s?.id && s.finishedAt > oldest) : [];
    } catch {
      return [];
    }
  }

  private write(list: PendingScore[]): void {
    try {
      if (list.length) localStorage.setItem(PENDING_KEY, JSON.stringify(list.slice(-PENDING_MAX)));
      else localStorage.removeItem(PENDING_KEY);
    } catch {
      // Storage blocked: this score can't be kept.
    }
  }
}
