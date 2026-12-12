import {
  Component,
  afterNextRender,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  LucideArrowDown,
  LucideArrowUp,
  LucideClipboardCheck,
  LucideImagePlus,
  LucidePencil,
  LucideRefreshCw,
  LucideStar,
  LucideTrash2,
  LucideX,
} from '@lucide/angular';
import { ArticleApi, type Article } from './article-api';
import {
  articleImageRead,
  articleImageWrite,
  readArticleImage,
  readArticleImages,
  type ArticleImage,
} from './article-management-api';
import { pimEditor } from './article-pim-editor';
import { ArticlePimReview } from './article-pim-review';
import { Preferences } from './preferences';
import { Feedback, StatusLabel } from './ui';

@Component({
  selector: 'erp-article-gallery',
  imports: [
    ArticlePimReview,
    Feedback,
    ReactiveFormsModule,
    StatusLabel,
    LucideArrowDown,
    LucideArrowUp,
    LucideClipboardCheck,
    LucideImagePlus,
    LucidePencil,
    LucideRefreshCw,
    LucideStar,
    LucideTrash2,
    LucideX,
  ],
  templateUrl: './article-gallery.html',
  styles: `
    img {
      display: block;
      max-inline-size: min(100%, 16rem);
      max-block-size: 16rem;
      object-fit: contain;
    }
    dd,
    option {
      overflow-wrap: anywhere;
    }
  `,
})
export class ArticleGallery {
  readonly article = input.required<Article>();
  protected readonly t = inject(Preferences).t;
  private readonly api = inject(ArticleApi);
  private readonly injector = inject(Injector);
  private readonly editField =
    viewChild<ElementRef<HTMLInputElement>>('editField');
  private readonly alt = viewChild<ElementRef<HTMLInputElement>>('alt');
  private readonly id = computed(() => this.article().id);
  protected readonly editor = pimEditor(
    this.id,
    articleImageRead,
    articleImageWrite,
    readArticleImages,
  );
  protected readonly selectedId = signal('');
  protected readonly selected = computed(() => {
    const items = this.editor.value()?.items;
    return items?.find(({ id }) => id === this.selectedId()) ?? items?.[0];
  });
  protected readonly editing = linkedSignal({
    source: this.editor.value,
    computation: (): 'upload' | 'describe' | null => null,
  });
  private readonly file = signal<File | null>(null);
  protected readonly invalid = signal(false);
  protected readonly form = new FormGroup({
    alt: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    primary: new FormControl(false, { nonNullable: true }),
  });
  private readonly previewSource = computed(() => {
    const gallery = this.editor.value();
    const image = this.selected();
    return gallery?.configured && image
      ? {
          image,
          id: this.id().toLowerCase(),
          context: this.api.scopedContext(),
        }
      : null;
  });
  protected readonly preview = linkedSignal({
    source: this.previewSource,
    computation: ():
      { url: string; alt: string } | 'denied' | 'unavailable' | null => null,
  });

  constructor() {
    effect((onCleanup) => {
      const source = this.previewSource();
      if (!source || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      let url: string | undefined;
      onCleanup(() => {
        controller.abort();
        if (url) URL.revokeObjectURL(url);
      });
      void readArticleImage(
        source.id,
        source.image,
        this.api.requestHeaders(),
        controller.signal,
      ).then((response) => {
        if (
          controller.signal.aborted ||
          this.previewSource() !== source ||
          !this.api.credentialStillCurrent()
        )
          return;
        if (response.kind === 'ready') {
          url = URL.createObjectURL(response.value);
          this.preview.set({ url, alt: source.image.alt });
        } else this.preview.set(response.kind);
      });
    });
  }

  protected edit(mode: 'upload' | 'describe') {
    const image = this.selected();
    this.file.set(null);
    this.invalid.set(false);
    this.form.reset(
      mode === 'describe' && image
        ? { alt: image.alt, description: image.description }
        : {},
    );
    this.editing.set(mode);
    afterNextRender(
      () => (this.editField() ?? this.alt())?.nativeElement.focus(),
      {
        injector: this.injector,
      },
    );
  }

  protected chooseFile(input: HTMLInputElement) {
    this.file.set(input.files?.[0] ?? null);
  }

  protected async reviewForm() {
    const gallery = this.editor.value();
    const mode = this.editing();
    if (!gallery || !mode || !this.editor.canWrite()) return;
    const { alt, description, primary } = this.form.getRawValue();
    const alt_text = alt.trim();
    const note = description.trim();
    if (!alt_text || [...alt_text].length > 250 || [...note].length > 1000) {
      this.invalid.set(true);
      return;
    }
    const expected_images_revision = gallery.revision;
    const details = [
      this.article().sku,
      `${this.t()('revision')}: ${gallery.revision}`,
      alt_text,
      note,
    ].filter(Boolean);
    if (mode === 'describe') {
      const image = this.selected();
      if (!image) return;
      this.editor.draft.set({
        label: 'pimDescribeImage',
        details: [image.alt, ...details],
        method: 'PUT',
        suffix: `/images/${image.id}`,
        json: { expected_images_revision, alt_text, description: note || null },
        matches: (value) =>
          value.revision === gallery.revision + 1 &&
          value.items.some(
            (item) =>
              item.id === image.id &&
              item.alt === alt_text &&
              item.description === note,
          ),
      });
    } else {
      const file = this.file();
      if (
        !file ||
        !gallery.configured ||
        gallery.items.length >= gallery.maxImages ||
        !file.size ||
        file.size > gallery.maxBytes ||
        !gallery.acceptedTypes.includes(file.type)
      ) {
        this.invalid.set(true);
        return;
      }
      const params = new URLSearchParams({
        expected_images_revision: String(gallery.revision),
        alt_text,
        description: note,
        primary: String(primary),
      });
      let hash: string;
      try {
        const digest = await crypto.subtle.digest(
          'SHA-256',
          await file.arrayBuffer(),
        );
        hash = Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, '0'),
        ).join('');
      } catch {
        if (this.editor.value() === gallery && this.file() === file)
          this.invalid.set(true);
        return;
      }
      const current = this.form.getRawValue();
      if (
        this.editor.value() !== gallery ||
        this.editing() !== mode ||
        this.file() !== file ||
        !this.editor.canWrite() ||
        this.editor.draft() ||
        current.alt !== alt ||
        current.description !== description ||
        current.primary !== primary
      )
        return;
      this.editor.draft.set({
        label: 'pimUploadImage',
        details: [
          file.name,
          ...details,
          ...(primary || !gallery.items.length
            ? [this.t()('pimPrimaryImage')]
            : []),
        ],
        method: 'POST',
        suffix: `/images?${params}`,
        file,
        matches: (value) =>
          value.revision === gallery.revision + 1 &&
          value.items.some(
            (item, index) =>
              !gallery.items.some(({ id }) => id === item.id) &&
              item.sha256 === hash &&
              item.alt === alt_text &&
              item.description === note &&
              (!(primary || !gallery.items.length) || index === 0),
          ),
      });
    }
    this.invalid.set(false);
  }

  protected reviewAction(
    action: 'primary' | 'remove' | 'up' | 'down',
    image: ArticleImage,
  ) {
    const gallery = this.editor.value();
    if (!gallery || !this.editor.canWrite()) return;
    const index = gallery.items.indexOf(image);
    if (index < 0) return;
    const expected_images_revision = gallery.revision;
    const details = [
      this.article().sku,
      `${this.t()('revision')}: ${gallery.revision}`,
      image.alt,
    ];
    if (action === 'remove' || action === 'primary') {
      const remove = action === 'remove';
      const nextPrimary = remove && index === 0 ? gallery.items[1] : undefined;
      this.editor.draft.set({
        label: remove ? 'pimRemoveImage' : 'pimMakePrimary',
        details: nextPrimary
          ? [...details, `${this.t()('pimPrimaryImage')}: ${nextPrimary.alt}`]
          : details,
        method: remove ? 'DELETE' : 'POST',
        suffix: `/images/${image.id}${remove ? `?expected_images_revision=${gallery.revision}` : '/make-primary'}`,
        json: remove ? undefined : { expected_images_revision },
        matches: (value) =>
          value.revision === gallery.revision + 1 &&
          (remove
            ? !value.items.some(({ id }) => id === image.id)
            : value.items[0]?.id === image.id),
      });
      return;
    }
    const next = index + (action === 'up' ? -1 : 1);
    if (next < 0 || next >= gallery.items.length) return;
    const ordered = [...gallery.items];
    [ordered[index], ordered[next]] = [ordered[next], ordered[index]];
    const image_ids = ordered.map(({ id }) => id);
    this.editor.draft.set({
      label: 'pimReorderImages',
      details: [
        ...details.slice(0, 2),
        ...ordered.map(({ alt }, i) =>
          i === 0
            ? `${this.t()('pimPrimaryImage')}: ${alt}`
            : `${i + 1}. ${alt}`,
        ),
      ],
      method: 'POST',
      suffix: '/images:reorder',
      json: { expected_images_revision, image_ids },
      matches: (value) =>
        value.revision === gallery.revision + 1 &&
        value.items.length === image_ids.length &&
        value.items.every(({ id }, i) => id === image_ids[i]),
    });
  }

  protected cancel(heading: HTMLElement) {
    this.editor.draft.set(null);
    this.editing.set(null);
    this.file.set(null);
    heading.focus();
  }

  protected save(heading: HTMLElement) {
    void this.editor.save();
    this.file.set(null);
    heading.focus();
  }
}
