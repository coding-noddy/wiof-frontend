import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { AngularFireStorage } from '@angular/fire/compat/storage';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import { Observable, firstValueFrom, from, of } from 'rxjs';
import { catchError, first, map } from 'rxjs/operators';
import { FIREBASE_COLLECTION } from '../app.constants';
import { VoiceItem, byNewestFirst, cleanVoiceItem } from '../models/VoiceItem';
import { uploadCompressedImage } from '../util/image-compression.util';
import { AdminWriteGuardService } from './admin-write-guard.service';
import { httpsCallable } from 'firebase/functions';
import { getWiofFunctions } from '../util/cloud-functions.util';

/** What "Fill from link" found on a page (functions/link-preview.js). */
export interface LinkPreview {
  title: string;
  summary: string;
  siteName: string;
  imageUrl: string;
  url: string;
  /** 'Instagram', 'Facebook'… when the site isn't read; '' otherwise. */
  notRead: string;
}

/**
 * WIOF Voice items (docs/VOICE_PROPOSAL.md). The public reads published
 * items only (firestore.rules), so the public list must filter on
 * published == true. Admins write, through Admin → Voice.
 */
@Injectable({
  providedIn: 'root'
})
export class VoiceService {
  constructor(
    private database: AngularFirestore,
    private storage: AngularFireStorage,
    private afAuth: AngularFireAuth,
    private adminWriteGuard: AdminWriteGuardService
  ) {}

  /** Published items, newest first, for /voice. */
  getPublishedItems(): Observable<VoiceItem[]> {
    return this.database
      .collection(FIREBASE_COLLECTION.VOICE_ITEMS, (ref) => ref.where('published', '==', true))
      .get()
      .pipe(map((snapshot) => snapshot.docs.map((doc) => ({ ...(doc.data() as VoiceItem), id: doc.id })).sort(byNewestFirst)));
  }

  /**
   * One item for /voice/{id}, or null when it doesn't exist. A draft is null
   * for the public (the rules refuse the read) and readable by admins, so
   * an admin can preview it before publishing.
   */
  getItem(id: string): Observable<VoiceItem | null> {
    return this.database
      .collection(FIREBASE_COLLECTION.VOICE_ITEMS)
      .doc(id)
      .get()
      .pipe(
        map((doc) => (doc.exists ? { ...(doc.data() as VoiceItem), id: doc.id } : null)),
        catchError(() => of(null))
      );
  }

  /** Every item, drafts included, for Admin → Voice. */
  getAllItems(): Observable<VoiceItem[]> {
    return this.database
      .collection(FIREBASE_COLLECTION.VOICE_ITEMS)
      .get()
      .pipe(map((snapshot) => snapshot.docs.map((doc) => ({ ...(doc.data() as VoiceItem), id: doc.id })).sort(byNewestFirst)));
  }

  /**
   * Creates or updates an item; resolves to its id. A new image is compressed
   * and uploaded first; a replaced or removed image is deleted afterwards.
   * publishedAt is set the first time it is published and then kept.
   * Admin-only, here and in firestore.rules.
   */
  saveItem(item: VoiceItem, newImage?: File, removeImage = false): Observable<string> {
    return from(
      this.adminWriteGuard.assertAdmin().then(async () => {
        let { imageName, imageUrl } = item;
        const oldImage = (newImage || removeImage) && item.imageName ? item.imageName : null;
        if (newImage) {
          imageName = `voice_${Date.now()}.${newImage.name.split('.').pop()}`;
          const path = `/${FIREBASE_COLLECTION.VOICE_IMAGE_STORAGE}/${imageName}`;
          await firstValueFrom(uploadCompressedImage(this.storage, path, newImage));
          imageUrl = await firstValueFrom(this.storage.ref(path).getDownloadURL());
        } else if (removeImage) {
          imageName = '';
          imageUrl = '';
        }
        const user = await firstValueFrom(this.afAuth.authState.pipe(first()));
        const publishedAt = item.publishedAt
          || (item.published ? firebase.firestore.FieldValue.serverTimestamp() : null);
        const data = {
          ...cleanVoiceItem({ ...item, imageName, imageUrl }),
          publishedAt,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          updatedBy: user?.email || user?.uid || ''
        };
        const collection = this.database.collection(FIREBASE_COLLECTION.VOICE_ITEMS);
        let id = item.id;
        if (id) {
          await collection.doc(id).set(data);
        } else {
          id = (await collection.add(data)).id;
        }
        if (oldImage) {
          await this.deleteImage(oldImage);
        }
        return id;
      })
    );
  }

  /** Deletes the item and its image. */
  deleteItem(item: VoiceItem): Observable<void> {
    return from(
      this.adminWriteGuard.assertAdmin().then(async () => {
        await this.database.collection(FIREBASE_COLLECTION.VOICE_ITEMS).doc(item.id).delete();
        if (item.imageName) {
          await this.deleteImage(item.imageName);
        }
      })
    );
  }

  /** "Fill from link" (admins): a page's title, summary, site name and image. */
  async previewLink(url: string): Promise<LinkPreview> {
    const result = await httpsCallable<{ url: string }, LinkPreview>(getWiofFunctions(), 'voiceLinkPreview')({ url });
    return result.data;
  }

  // ─── Likes (posts only; firestore.rules) ──────────────────────────────

  /** Every post's like count, by item id; missing means none yet. */
  getLikeCounts(): Observable<Record<string, number>> {
    return this.database
      .collection(FIREBASE_COLLECTION.VOICE_LIKE_COUNTS)
      .get()
      .pipe(
        map((snapshot) => Object.fromEntries(snapshot.docs.map((doc) => [doc.id, Number((doc.data() as any)?.count) || 0]))),
        catchError(() => of({}))
      );
  }

  /** One post's like count (0 when nobody has liked it yet). */
  getLikeCount(itemId: string): Observable<number> {
    return this.database
      .collection(FIREBASE_COLLECTION.VOICE_LIKE_COUNTS)
      .doc(itemId)
      .get()
      .pipe(
        map((doc) => Number((doc.data() as any)?.count) || 0),
        catchError(() => of(0))
      );
  }

  /** Whether this member has liked the post. */
  async hasLiked(itemId: string, uid: string): Promise<boolean> {
    try {
      return (await firstValueFrom(this.likeDoc(itemId, uid).get())).exists;
    } catch {
      return false;
    }
  }

  /** How many posts this member has liked (their own likes only; firestore.rules). */
  async countMyLikes(uid: string): Promise<number> {
    try {
      const snap = await firstValueFrom(
        this.database.collection(FIREBASE_COLLECTION.VOICE_LIKES, (ref) => ref.where('userId', '==', uid)).get()
      );
      return snap.size;
    } catch {
      return 0;
    }
  }

  /** Likes or unlikes; the count is recounted by the server within seconds. */
  async setLiked(itemId: string, uid: string, liked: boolean): Promise<void> {
    const ref = this.likeDoc(itemId, uid);
    if (liked) {
      await ref.set({ itemId, userId: uid, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
    } else {
      await ref.delete();
    }
  }

  private likeDoc(itemId: string, uid: string) {
    return this.database.collection(FIREBASE_COLLECTION.VOICE_LIKES).doc(`${itemId}_${uid}`);
  }

  /** A missing image file isn't an error: the doc is what matters. */
  private async deleteImage(imageName: string): Promise<void> {
    try {
      await firstValueFrom(this.storage.ref(`/${FIREBASE_COLLECTION.VOICE_IMAGE_STORAGE}/${imageName}`).delete());
    } catch (e) {
      console.warn('Could not delete old Voice image', imageName, e);
    }
  }
}
