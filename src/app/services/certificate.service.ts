import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { httpsCallable } from 'firebase/functions';
import { Observable, from, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap } from 'rxjs/operators';
import { FIREBASE_COLLECTION } from '../app.constants';
import {
  Certificate,
  CertificateChange,
  CertificateKind,
  CertificateProgramType,
  CertificateRecipient,
  IssueResult,
  PublicCertificate
} from '../models/Certificate';
import { getWiofFunctions } from '../util/cloud-functions.util';
import { AuthService } from './auth.service';

const byNewest = (a: { programDate: string; certId: string }, b: { programDate: string; certId: string }) =>
  b.programDate.localeCompare(a.programDate) || a.certId.localeCompare(b.certId);

/**
 * Certificates (docs/CERTIFICATES.md). Reads go straight to Firestore (the
 * rules decide who sees what); every write goes through a Cloud Function.
 */
@Injectable({ providedIn: 'root' })
export class CertificateService {
  /**
   * The signed-in member's valid certificates, newest first. Matched on the
   * email they signed in with (Google has verified it). Empty when signed out.
   */
  readonly mine$: Observable<Certificate[]>;

  constructor(private db: AngularFirestore, private auth: AuthService) {
    this.mine$ = this.auth.currentUser$.pipe(
      switchMap((user) => {
        const email = (user?.email || '').toLowerCase();
        if (!user || !email || !user.emailVerified) return of([] as Certificate[]);
        return this.db
          .collection<Certificate>(FIREBASE_COLLECTION.CERTIFICATES, (ref) => ref.where('recipientEmail', '==', email))
          .get()
          .pipe(
            map((snap) => snap.docs.map((d) => d.data()).filter((c) => c.status === 'valid').sort(byNewest)),
            catchError(() => of([] as Certificate[]))
          );
      }),
      shareReplay({ bufferSize: 1, refCount: true })
    );
  }

  /** Anyone: one certificate's public part, or null if there's none with that ID. */
  getPublic(certId: string): Observable<PublicCertificate | null> {
    return this.db
      .collection(FIREBASE_COLLECTION.CERTIFICATE_PUBLIC)
      .doc<PublicCertificate>(certId)
      .get()
      .pipe(map((snap) => (snap.exists ? (snap.data() as PublicCertificate) : null)));
  }

  /** True when the signed-in member is the one it was issued to (or an admin). */
  canSeeFull(certId: string): Observable<boolean> {
    return this.db
      .collection(FIREBASE_COLLECTION.CERTIFICATES)
      .doc(certId)
      .get()
      .pipe(
        map((snap) => snap.exists),
        catchError(() => of(false))
      );
  }

  /** Admin: every certificate for one programme, revoked ones included. */
  forProgram(programId: string): Observable<Certificate[]> {
    return this.db
      .collection<Certificate>(FIREBASE_COLLECTION.CERTIFICATES, (ref) => ref.where('programId', '==', programId))
      .get()
      .pipe(map((snap) => snap.docs.map((d) => d.data()).sort((a, b) => a.recipientName.localeCompare(b.recipientName))));
  }

  /** Admin: every certificate issued to one email, across programmes. */
  forEmail(email: string): Observable<Certificate[]> {
    return this.db
      .collection<Certificate>(FIREBASE_COLLECTION.CERTIFICATES, (ref) =>
        ref.where('recipientEmail', '==', email.trim().toLowerCase())
      )
      .get()
      .pipe(map((snap) => snap.docs.map((d) => d.data()).sort(byNewest)));
  }

  /** Admin: issues certificates for a programme that has ended. */
  issue(programType: CertificateProgramType, programId: string, kind: CertificateKind, recipients: CertificateRecipient[]): Observable<IssueResult> {
    const call = httpsCallable<unknown, IssueResult>(getWiofFunctions(), 'issueCertificates');
    return from(call({ programType, programId, kind, recipients }).then((r) => r.data));
  }

  /** Admin: fixes the name on one, revokes it, or restores it. */
  update(certId: string, action: 'rename' | 'revoke' | 'restore', extra: { name?: string; reason?: string } = {}): Observable<{ status: string; recipientName: string }> {
    const call = httpsCallable<unknown, { status: string; recipientName: string }>(getWiofFunctions(), 'updateCertificate');
    return from(call({ certId, action, ...extra }).then((r) => r.data));
  }

  /** Admin: every change made to one certificate, newest first. */
  history(certId: string): Observable<CertificateChange[]> {
    return this.db
      .collection(FIREBASE_COLLECTION.CERTIFICATES)
      .doc(certId)
      .collection<CertificateChange>('history', (ref) => ref.orderBy('at', 'desc'))
      .get()
      .pipe(map((snap) => snap.docs.map((d) => d.data())));
  }

  /** Admin: signs every certificate issued before signing existed. */
  signUnsigned(): Observable<{ signed: number }> {
    const call = httpsCallable<unknown, { signed: number }>(getWiofFunctions(), 'signUnsignedCertificates');
    return from(call({}).then((r) => r.data));
  }

  /** The certificate's public address, for sharing and printing on it. */
  static url(certId: string): string {
    return `${window.location.origin}/certificate/${certId}`;
  }
}
