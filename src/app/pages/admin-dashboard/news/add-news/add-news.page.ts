import { Component, OnInit } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, throwError, of } from 'rxjs';
import { catchError, switchMap, takeUntil } from 'rxjs/operators';
import {
  MEDIA_TYPE,
  PAGE_CATEGORY_MAP,
  UI_MESSAGES,
  ITEMS
} from 'src/app/app.constants';
import { News } from 'src/app/models/News';
import { newsVideoFrom } from 'src/app/models/NewsVideo';

/** Empty, or a link the site can show as a video (see NewsVideo). */
function videoLinkValidator(control: AbstractControl): ValidationErrors | null {
  const value = (control.value || '').trim();
  return !value || newsVideoFrom(value) ? null : { videoLink: true };
}
import { NewsService } from 'src/app/services/news.service';
import { AppUtilService } from 'src/app/util/AppUtilService';
import { UiUtilService } from 'src/app/util/UiUtilService';

import { quillSemanticHtml } from 'src/app/util/quill-html.util';
@Component({
    selector: 'app-add-news',
    templateUrl: './add-news.page.html',
    styleUrls: ['./add-news.page.scss'],
    standalone: false
})
export class AddNewsPage implements OnInit {
  /** Saved HTML with normal spaces (see quillSemanticHtml). */
  readonly quillHtml = quillSemanticHtml;

  isEditMode = false;
  news: News = {} as News;
  addNewsForm: FormGroup;
  loader;
  destroy$: Subject<boolean> = new Subject();
  imageToDisplay: string;
  imageToSave: any;
  categories: string[] = Object.values(PAGE_CATEGORY_MAP);

  pageContent = {
    addNewsTitle: 'Add News',
    editNewsTitle: 'Edit News',
    headlineLabel: 'Headline',
    contentLabel: 'Overview',
    categoryLabel: 'Category',
    newsDateLabel: 'News Date',
    mediaLinkLabel: 'Video link (YouTube, Vimeo, a video file, or any https page with the video)',
    videoLinkLabel: 'Video link (optional): adds a play button on the photo',
    videoLinkHelp:
      'YouTube and Vimeo play on the site. Other links (Instagram, Facebook, X, news sites) open in a new tab.',
    videoLinkError: 'Use a full https link, or a YouTube video ID.',
    selectImageLabel: 'Select Image',
    mediaTypeLabel: 'Media Type',
    newsSourceLabel: 'News Source URL',
    newsSourceDescLabel:
      'Link to read more information about the news or news source',
    saveNewsLabel: 'Save',
    cancelLabel: 'Cancel'
  };

  constructor(
    private uiUtil: UiUtilService,
    private newsService: NewsService,
    private route: ActivatedRoute,
    private router: Router,
    private appUtil: AppUtilService
  ) {}

  ngOnInit() {
    this.news = {} as News;
    this.route.paramMap.subscribe((param) => {
      if (param.has('mode') && param.get('mode') === 'edit') {
        this.news = this.newsService.getViewEditModeNews();
        this.news.image$?.subscribe((imageData) => {
          this.imageToDisplay = imageData;
        });
        if (!this.news) {
          this.router.navigateByUrl('/admin-dashboard/manage-news');
          return;
        }
        this.isEditMode = true;
        this.addNewsForm = this.initFormByNews(this.news);
      } else {
        this.isEditMode = false;
        this.addNewsForm = this.initForm();
      }
    });

    this.addNewsForm.get('mediaType').valueChanges.subscribe((mediaType) => {
      const mediaLink = this.addNewsForm.get('mediaLink');
      if (mediaType === MEDIA_TYPE.IMAGE) {
        this.addNewsForm.get('image').setValidators(Validators.required);
        mediaLink.clearValidators();
      } else if (mediaType === MEDIA_TYPE.VIDEO) {
        mediaLink.setValidators([Validators.required, videoLinkValidator]);
      }
      mediaLink.updateValueAndValidity();
    });
  }

  private initForm() {
    return new FormGroup({
      headline: new FormControl('', Validators.required),
      content: new FormControl('', Validators.required),
      category: new FormControl('', Validators.required),
      date: new FormControl('', Validators.required),
      mediaType: new FormControl('', Validators.required),
      mediaLink: new FormControl(''),
      videoLink: new FormControl('', videoLinkValidator),
      image: new FormControl(''),
      newsSource: new FormControl('', Validators.required)
    });
  }

  private initFormByNews(news: News) {
    return new FormGroup({
      headline: new FormControl(news.headline, Validators.required),
      content: new FormControl(news.content, Validators.required),
      category: new FormControl(news.category, Validators.required),
      date: new FormControl(new Date(news.date), Validators.required),
      mediaType: new FormControl(news.mediaType, Validators.required),
      mediaLink: new FormControl(news.mediaLink),
      videoLink: new FormControl(news.videoLink || '', videoLinkValidator),
      image: new FormControl(''),
      newsSource: new FormControl(news.newsSource, Validators.required)
    });
  }

  onFileSelected(event) {
    this.appUtil.onFileSelected(event, this);
  }

  async onSubmit() {
    if (this.addNewsForm.valid) {
      console.log(this.addNewsForm.value);
      this.news = this.createByForm(
        this.addNewsForm,
        this.news,
        this.isEditMode
      );
      this.loader = await this.uiUtil.showLoader(
        UI_MESSAGES.SAVE_IN_PROGRESS.replace(
          UI_MESSAGES.PLACEHOLDER,
          ITEMS.NEWS
        )
      );
      this.newsService
        .saveNews(this.news)
        .pipe(
          switchMap((data) => {
            console.log(data);
            if (this.imageToSave !== undefined) {
              return this.newsService.saveNewsImage(
                this.imageToSave,
                this.news.mediaLink
              );
            } else {
              return of(true);
            }
          }),
          takeUntil(this.destroy$),
          catchError((err) => {
            return throwError(err);
          })
        )
        .subscribe(
          (response) => {
            this.loader.dismiss();
            if (!this.isEditMode) {
              this.addNewsForm.reset();
              this.imageToDisplay = null;
              this.imageToSave = null;
            }
            this.uiUtil.presentToast(
              UI_MESSAGES.SUCCESS_ADD_ITEM_DESC.replace(
                UI_MESSAGES.PLACEHOLDER,
                ITEMS.NEWS
              ),
              'success'
            );
          },
          (error) => {
            console.log(error);
            this.loader.dismiss();
            this.uiUtil.presentToast(
              UI_MESSAGES.FAILURE_ADD_ITEM_DESC.replace(
                UI_MESSAGES.PLACEHOLDER,
                ITEMS.NEWS
              ),
              'error'
            );
          }
        );
    }
  }

  private createByForm(
    addNewsForm: FormGroup,
    news: News,
    isEditMode: boolean
  ) {
    const mediaLink =
      addNewsForm.value.mediaType === MEDIA_TYPE.VIDEO
        ? addNewsForm.value.mediaLink
        : isEditMode && news.mediaLink !== undefined
        ? news.mediaLink
        : this.appUtil.formatImageName('news_', this.imageToSave);
    const saved = new News(
      isEditMode ? news.newsId : null,
      addNewsForm.value.headline,
      addNewsForm.value.content,
      addNewsForm.value.category,
      new Date(addNewsForm.value.date).getTime(),
      mediaLink,
      addNewsForm.value.mediaType,
      addNewsForm.value.newsSource
    );
    // An empty string (not undefined) so an edit can also remove the link.
    saved.videoLink =
      addNewsForm.value.mediaType === MEDIA_TYPE.IMAGE ? (addNewsForm.value.videoLink || '').trim() : '';
    if (addNewsForm.value.mediaType === MEDIA_TYPE.VIDEO) saved.mediaLink = (mediaLink || '').trim();
    return saved;
  }
}
