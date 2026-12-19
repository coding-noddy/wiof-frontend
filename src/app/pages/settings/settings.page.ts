import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { first, takeUntil } from 'rxjs/operators';
import firebase from 'firebase/compat/app';
import { FOLLOW_UP_LATER_KEY } from 'src/app/models/FollowUp';

import { AuthService } from 'src/app/services/auth.service';
import { UserProfileService, validateAvatarFile } from 'src/app/services/user-profile.service';
import { UiUtilService } from 'src/app/util/UiUtilService';
import { noWhitespaceOnlyValidator, maxArrayLength } from './settings.validators';
import { ELEMENTS } from 'src/app/app.constants';

/**
 * What this device remembers about the member's activity, cleared with a
 * reset (8.16.0): the last "About how much?" amounts and the "Not yet"
 * answers to "Did you try it?". Settings-like memories (consent, the
 * welcome, "Hide for today") stay.
 */
export function clearDeviceEngagement(includeActions: boolean): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k === FOLLOW_UP_LATER_KEY || (includeActions && k.startsWith('wiof_impact_amount_')))) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Storage unavailable: nothing to clear.
  }
}

import { BuddyService } from 'src/app/services/buddy.service';
import { BuddySpecies } from 'src/app/models/Buddy';
@Component({
    selector: 'app-settings',
    templateUrl: './settings.page.html',
    styleUrls: ['./settings.page.scss'],
    standalone: false
})
export class SettingsPage implements OnDestroy {
  private destroy$ = new Subject<void>();
  private lastUid: string | null = null;

  @ViewChild('avatarFileInput') avatarFileInputRef!: ElementRef<HTMLInputElement>;

  // Elements list in fixed order
  readonly elementsList: string[] = [
    ELEMENTS.EARTH,
    ELEMENTS.ENERGY,
    ELEMENTS.AIR,
    ELEMENTS.WATER,
    ELEMENTS.SPIRIT
  ];

  // Brand color per element — teal at start/middle/end, marigold for Energy,
  // brown for Earth (same rule used by life-elements/onboarding-overlay).
  private readonly elementColorClasses: { [element: string]: string } = {
    [ELEMENTS.EARTH]: 'color-brown',
    [ELEMENTS.ENERGY]: 'color-marigold',
    [ELEMENTS.AIR]: 'color-teal',
    [ELEMENTS.WATER]: 'color-teal',
    [ELEMENTS.SPIRIT]: 'color-teal'
  };

  elementColorClass(element: string): string {
    return this.elementColorClasses[element] || 'color-teal';
  }

  // Reactive form
  profileForm: FormGroup = new FormGroup({
    firstName: new FormControl('', [
      Validators.required,
      Validators.maxLength(50),
      noWhitespaceOnlyValidator
    ]),
    // Optional: people with one name must be able to save the rest too.
    lastName: new FormControl('', [Validators.maxLength(50)]),
    // None chosen yet is fine: a new member must still be able to save their name.
    // (Once chosen, the last one can't be taken off: toggleElement.)
    preferredElements: new FormControl([], [maxArrayLength(5)])
  });

  // State properties
  isLoading = true;
  hasError = false;
  isSaving = false;
  isSigningOut = false;
  isResettingData = false;
  showResetModal = false;
  resetConfirmation = '';
  userEmail = '';
  memberSince = '';
  private previousElements: string[] = [];

  // Avatar state
  photoURL = '';
  avatarPreviewUrl: string | null = null;
  selectedAvatarFile: File | null = null;
  isUploadingPhoto = false;
  isRemovingPhoto = false;

  constructor(
    private authService: AuthService,
    private userProfileService: UserProfileService,
    private uiUtil: UiUtilService,
    private router: Router,
    private buddies: BuddyService
  ) {
    // WIOF Buddy as the member's picture (only offered once they have one).
    this.buddies.state.pipe(takeUntil(this.destroy$)).subscribe((s) => {
      this.buddy = s?.species || null;
      this.avatarChoice = s?.profile?.avatarChoice === 'buddy' ? 'buddy' : 'own';
    });
  }

  /** The member's buddy, if they have one. */
  buddy: BuddySpecies | null = null;
  /** Their picture across the site: their own photo or their buddy. */
  avatarChoice: 'buddy' | 'own' = 'own';
  savingAvatarChoice = false;

  get usesBuddyPicture(): boolean {
    return !!this.buddy && this.avatarChoice === 'buddy';
  }

  async setBuddyPicture(useBuddy: boolean): Promise<void> {
    if (!this.lastUid || !this.buddy || this.savingAvatarChoice) return;
    const choice = useBuddy ? 'buddy' : 'own';
    const before = this.avatarChoice;
    this.avatarChoice = choice;
    this.savingAvatarChoice = true;
    try {
      await this.userProfileService.setAvatarChoice(this.lastUid, choice);
      void this.uiUtil.presentToast(useBuddy ? `Your ${this.buddy.commonName} is now your picture.` : 'Your own photo is back.', 'success');
    } catch (err) {
      this.avatarChoice = before;
      void this.uiUtil.presentToast("Couldn't change your picture just now.", 'error');
    } finally {
      this.savingAvatarChoice = false;
    }
  }

  /**
   * Ionic lifecycle hook — fires every time the page becomes visible.
   * Subscribes to auth state and triggers profile load.
   */
  /** From /delete-account: bring the Delete My Account section into view. */
  ionViewDidEnter(): void {
    if (typeof window === 'undefined' || window.location.hash !== '#delete-account') return;
    setTimeout(() => {
      const el = document.getElementById('delete-account');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus({ preventScroll: true });
    }, 600);
  }

  ionViewWillEnter(): void {
    this.authService.currentUser$
      .pipe(
        first(user => user !== null),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (user) => {
          if (user) {
            this.lastUid = user.uid;
            this.loadProfile(user.uid);
          }
        },
        error: () => {
          this.isLoading = false;
          this.hasError = true;
        }
      });
  }

  /**
   * Fetches the user profile and populates the form and read-only fields.
   */
  loadProfile(uid: string): void {
    this.isLoading = true;
    this.hasError = false;

    this.userProfileService.getProfile(uid)
      .pipe(
        first(),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (profile) => {
          if (profile) {
            // firstName/lastName didn't exist before this feature shipped —
            // every profile created before then has only displayName (a
            // single Google-provided full name). Back the split fields out
            // of it the first time this page loads for that account rather
            // than requiring a backend migration; once the user saves, the
            // profile has real firstName/lastName and this path never
            // triggers again for them.
            const { firstName, lastName } = this.splitDisplayName(
              profile.firstName, profile.lastName, profile.displayName
            );
            this.profileForm.patchValue({
              firstName,
              lastName,
              preferredElements: profile.preferredElements || []
            });

            // Store initial elements for revert logic
            this.previousElements = [...(profile.preferredElements || [])];

            // Populate read-only fields
            this.userEmail = profile.email || '';
            this.photoURL = profile.photoURL || '';
            this.memberSince = profile.joinedDate
              ? this.formatJoinedDate(profile.joinedDate)
              : '';
          } else {
            this.hasError = true;
          }
          this.isLoading = false;
        },
        error: () => {
          this.hasError = true;
          this.isLoading = false;
        }
      });
  }

  /**
   * Resolves the form's starting firstName/lastName values: the real
   * fields if the profile already has them, otherwise a best-effort split
   * of the legacy single-field displayName (first word -> firstName, the
   * rest -> lastName) so an existing user sees their name pre-filled
   * instead of a blank form the first time they visit post-launch.
   */
  private splitDisplayName(
    firstName: string | undefined,
    lastName: string | undefined,
    displayName: string | undefined
  ): { firstName: string; lastName: string } {
    if (firstName || lastName) {
      return { firstName: firstName || '', lastName: lastName || '' };
    }
    const parts = (displayName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return { firstName: '', lastName: '' };
    }
    return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
  }

  /**
   * Re-attempts profile load with the last known UID.
   */
  retry(): void {
    if (this.lastUid) {
      this.loadProfile(this.lastUid);
    }
  }

  /**
   * Converts a Firestore Timestamp to "MMMM D, YYYY" format.
   * E.g., "January 5, 2024"
   */
  formatJoinedDate(timestamp: firebase.firestore.Timestamp): string {
    const date = timestamp.toDate();
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const month = months[date.getMonth()];
    const day = date.getDate();
    const year = date.getFullYear();
    return `${month} ${day}, ${year}`;
  }

  /**
   * Validates the form, trims the name fields, and saves firstName/lastName
   * (plus the derived displayName, kept in sync for every other screen that
   * still reads it — header, avatar dropdown, admin users list) and
   * preferred elements to Firestore.
   */
  async onSave(): Promise<void> {
    if (this.profileForm.invalid) {
      return;
    }

    this.isSaving = true;

    try {
      const trimmedFirstName = (this.profileForm.get('firstName')!.value as string).trim();
      const trimmedLastName = ((this.profileForm.get('lastName')!.value as string) || '').trim();
      const displayName = `${trimmedFirstName} ${trimmedLastName}`.trim();
      const selectedElements = this.profileForm.get('preferredElements')!.value as string[];

      const sanitizedPayload = this.userProfileService.sanitizeUpdate({
        firstName: trimmedFirstName,
        lastName: trimmedLastName,
        displayName
      });

      await this.userProfileService.updateProfile(this.lastUid!, sanitizedPayload);
      await this.userProfileService.updatePreferredElements(this.lastUid!, selectedElements);
      // The header and greetings read the name from the sign-in account; the save itself is already done.
      await this.authService.updateAuthProfile({ displayName }).catch((err) => console.warn('Name refresh failed:', err));

      await this.uiUtil.presentToast('Settings saved successfully', 'success');
    } catch (error) {
      await this.uiUtil.presentToast('Failed to save settings. Please try again.', 'error');
    } finally {
      this.isSaving = false;
    }
  }

  /**
   * Signs the user out and navigates to /home.
   * On failure, shows an error toast and re-enables the sign-out button.
   */
  async onSignOut(): Promise<void> {
    this.isSigningOut = true;
    try {
      await this.authService.logout();
      this.router.navigate(['/home']);
    } catch (error) {
      await this.uiUtil.presentToast('Sign-out failed. Please try again.', 'error', 5000);
    } finally {
      // Also after success: Ionic can keep this page for the next sign-in.
      this.isSigningOut = false;
    }
  }

  /** "Also clear my Take Action progress" (8.16.0): off unless ticked. */
  resetIncludeActions = false;
  /** "Also clear my Planet Passport" (Passport v1, D2): off unless ticked; stamps are kept otherwise. */
  resetIncludePassport = false;

  openResetModal(): void {
    if (!this.lastUid || this.isResettingData) {
      return;
    }
    this.resetConfirmation = '';
    this.resetIncludeActions = false;
    this.resetIncludePassport = false;
    this.showResetModal = true;
  }

  // "Delete my account" (Google Play: members can delete their account in the app).
  showDeleteModal = false;
  deleteConfirmation = '';
  isDeletingAccount = false;

  openDeleteModal(): void {
    if (!this.lastUid || this.isDeletingAccount) return;
    this.deleteConfirmation = '';
    this.showDeleteModal = true;
  }

  cancelDelete(): void {
    if (this.isDeletingAccount) return;
    this.showDeleteModal = false;
    this.deleteConfirmation = '';
  }

  async confirmDelete(): Promise<void> {
    if (!this.lastUid || this.isDeletingAccount || this.deleteConfirmation.trim().toUpperCase() !== 'DELETE') return;
    this.isDeletingAccount = true;
    try {
      await this.authService.deleteAccount();
      this.showDeleteModal = false;
      clearDeviceEngagement(true);
      try { Object.keys(localStorage).filter((k) => k.startsWith('wiof_buddy')).forEach((k) => localStorage.removeItem(k)); } catch { /* storage unavailable */ }
      await this.uiUtil.presentToast('Your account and your data were deleted. Thank you for being part of WIOF.', 'success', 6000);
      await this.router.navigate(['/home']);
    } catch (error: any) {
      const code = error?.code || error?.message || '';
      const message = code === 'sign-in-again'
        ? 'Please sign out, sign in again, and then delete your account.'
        : /popup-closed|cancelled-popup|popup-blocked/.test(code)
          ? 'Please confirm with Google to delete your account.'
          : code === 'functions/failed-precondition' && error?.message && error.message !== 'recent-login'
            ? error.message
            : 'Could not delete your account. Please try again; trying again is safe.';
      await this.uiUtil.presentToast(message, 'error', 6000);
    } finally {
      this.isDeletingAccount = false;
    }
  }

  cancelReset(): void {
    if (this.isResettingData) {
      return;
    }
    this.showResetModal = false;
    this.resetConfirmation = '';
  }

  async confirmReset(): Promise<void> {
    if (!this.lastUid || this.isResettingData || this.resetConfirmation.trim().toUpperCase() !== 'RESET') {
      return;
    }

    this.showResetModal = false;

    this.isResettingData = true;
    try {
      const result = await this.userProfileService.resetEngagementData(this.lastUid, this.resetIncludeActions, this.resetIncludePassport);
      clearDeviceEngagement(this.resetIncludeActions);
      const clearedCount = result.deletedActivityCount + result.deletedSavedContentCount + (result.deletedActionCount || 0) + (result.deletedStampCount || 0);
      const message = clearedCount > 0
        ? (result.includeActions ? 'Your engagement data and Take Action progress were cleared.' : 'Your engagement data was cleared. Your Take Action progress is kept.')
        : 'You had no engagement data to clear.';
      const fullMessage = result.includePassport && clearedCount > 0 ? `${message} Your Planet Passport was cleared.` : message;
      // Stays signed in (8.16.0): the account is still theirs. Pages reload their data when opened.
      await this.uiUtil.presentToast(fullMessage, 'success', 5000);
      await this.router.navigate(['/my-journey']);
    } catch (error) {
      // resetEngagementData is idempotent — safe to retry, and a retry will
      // only touch whatever's actually left, never double-clear or error on
      // already-clean data.
      await this.uiUtil.presentToast('Could not clear your engagement data. Please try again — retrying is safe.', 'error', 5000);
    } finally {
      this.isResettingData = false;
    }
  }

  /**
   * Returns true if the given element option should be disabled.
   * An option is disabled when 5 elements are already selected
   * and this option is NOT one of the currently selected elements.
   */
  isElementDisabled(element: string): boolean {
    const selected: string[] = this.profileForm.get('preferredElements')!.value || [];
    return selected.length >= 5 && !selected.includes(element);
  }

  /**
   * Handles ionChange on the preferred elements select.
   * Prevents deselecting the last remaining element by reverting the value.
   */
  onElementsChange(event: any): void {
    const newValue: string[] = event.detail.value || [];
    const control = this.profileForm.get('preferredElements')!;

    if (newValue.length === 0) {
      // Revert to previous value — cannot deselect the last element
      // Use emitEvent: false to avoid triggering ionChange again
      control.setValue(this.previousElements, { emitEvent: false });
      return;
    }

    // Store current value as previous for next change
    this.previousElements = [...newValue];
  }

  /** Returns true if `element` is currently one of the selected preferences. */
  isElementSelected(element: string): boolean {
    const selected: string[] = this.profileForm.get('preferredElements')!.value || [];
    return selected.includes(element);
  }

  /**
   * Pill-toggle equivalent of onElementsChange: adds/removes one element,
   * enforcing the same min-1/max-5 rules the select used to enforce via
   * isElementDisabled + the empty-selection revert above.
   */
  toggleElement(element: string): void {
    const control = this.profileForm.get('preferredElements')!;
    const current: string[] = control.value || [];
    const isSelected = current.includes(element);

    if (isSelected) {
      if (current.length <= 1) {
        return;
      }
      const next = current.filter((e) => e !== element);
      control.setValue(next);
      this.previousElements = [...next];
    } else {
      if (current.length >= 5) {
        return;
      }
      const next = [...current, element];
      control.setValue(next);
      this.previousElements = [...next];
    }
  }

  /**
   * Returns the fallback initial shown when no profile photo is available.
   */
  /** Live "First Last" preview shown beside the avatar while editing. */
  get fullNamePreview(): string {
    const first = (this.profileForm.get('firstName')!.value as string) || '';
    const last = (this.profileForm.get('lastName')!.value as string) || '';
    return `${first} ${last}`.trim();
  }

  get avatarInitial(): string {
    const name = (this.profileForm.get('firstName')!.value as string) || '';
    if (name.trim().length > 0) {
      return name.trim().charAt(0).toUpperCase();
    }
    return this.userEmail ? this.userEmail.charAt(0).toUpperCase() : 'U';
  }

  /**
   * Opens the native file picker for choosing a new avatar image.
   */
  triggerAvatarFilePicker(): void {
    if (this.isUploadingPhoto || this.isRemovingPhoto) {
      return;
    }
    this.avatarFileInputRef.nativeElement.click();
  }

  /**
   * Validates the chosen file and shows a local preview.
   * Invalid files (wrong type/too large) are rejected with a toast.
   */
  onAvatarFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = '';

    if (!file) {
      return;
    }

    const validation = validateAvatarFile(file);
    if (!validation.valid) {
      this.uiUtil.presentToast(validation.error || 'Invalid image file.', 'error');
      return;
    }

    this.discardPendingAvatarPreview();
    this.selectedAvatarFile = file;
    this.avatarPreviewUrl = URL.createObjectURL(file);
  }

  /**
   * Discards the currently selected (not-yet-saved) avatar preview.
   */
  cancelAvatarSelection(): void {
    this.discardPendingAvatarPreview();
  }

  /**
   * Uploads the selected avatar file to Storage, updates Firestore and
   * Firebase Auth photoURL, and refreshes local state. Restores the
   * previous avatar if any step fails.
   */
  async confirmAvatarUpload(): Promise<void> {
    if (!this.selectedAvatarFile || !this.lastUid || this.isUploadingPhoto || this.isRemovingPhoto) {
      return;
    }

    const uid = this.lastUid;
    const file = this.selectedAvatarFile;
    const previousPhotoURL = this.photoURL;

    this.isUploadingPhoto = true;
    try {
      const downloadURL = await this.userProfileService.uploadAvatar(uid, file).toPromise();
      await this.userProfileService.updatePhotoURL(uid, downloadURL as string);
      await this.authService.updateAuthProfile({ photoURL: downloadURL as string });

      this.photoURL = downloadURL as string;
      this.discardPendingAvatarPreview();
      await this.uiUtil.presentToast('Profile photo updated.', 'success');
    } catch (error) {
      console.error('Avatar upload failed:', error);
      this.photoURL = previousPhotoURL;
      this.discardPendingAvatarPreview();
      await this.uiUtil.presentToast('Could not update your profile photo. Please try again.', 'error');
    } finally {
      this.isUploadingPhoto = false;
    }
  }

  /**
   * Removes the current avatar from Storage/Firestore/Auth. Restores the
   * previous avatar reference locally if removal fails.
   */
  async removeAvatarPhoto(): Promise<void> {
    if (!this.lastUid || !this.photoURL || this.isUploadingPhoto || this.isRemovingPhoto) {
      return;
    }

    const uid = this.lastUid;
    const previousPhotoURL = this.photoURL;

    this.isRemovingPhoto = true;
    try {
      await this.userProfileService.removeAvatar(uid);
      await this.authService.updateAuthProfile({ photoURL: '' });
      this.photoURL = '';
      await this.uiUtil.presentToast('Profile photo removed.', 'success');
    } catch (error) {
      console.error('Avatar removal failed:', error);
      this.photoURL = previousPhotoURL;
      await this.uiUtil.presentToast('Could not remove your profile photo. Please try again.', 'error');
    } finally {
      this.isRemovingPhoto = false;
    }
  }

  private discardPendingAvatarPreview(): void {
    if (this.avatarPreviewUrl) {
      URL.revokeObjectURL(this.avatarPreviewUrl);
    }
    this.avatarPreviewUrl = null;
    this.selectedAvatarFile = null;
  }

  ngOnDestroy(): void {
    this.discardPendingAvatarPreview();
    this.destroy$.next();
    this.destroy$.complete();
  }
}
