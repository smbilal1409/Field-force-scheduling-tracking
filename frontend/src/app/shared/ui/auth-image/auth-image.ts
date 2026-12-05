import { HttpClient } from '@angular/common/http';
import { Directive, ElementRef, OnDestroy, effect, inject, input } from '@angular/core';

/**
 * Report photos are served by the API only to authorised users, but a plain <img src="/api/..."> cannot
 * send the bearer token. This directive downloads the image with HttpClient (the interceptor adds the
 * token), turns it into a local blob: URL and puts that in src. The blob URL is released afterwards.
 *
 *   <img [appAuthSrc]="photo.url" alt="…">
 */
@Directive({ selector: 'img[appAuthSrc]', host: { '[class.loading]': '!loaded' } })
export class AuthImage implements OnDestroy {
  readonly appAuthSrc = input.required<string>();

  private readonly http = inject(HttpClient);
  private readonly img = inject<ElementRef<HTMLImageElement>>(ElementRef);
  private objectUrl: string | null = null;
  protected loaded = false;

  constructor() {
    effect(() => {
      const url = this.appAuthSrc();
      this.http.get(url, { responseType: 'blob' }).subscribe({
        next: (blob) => {
          this.release();
          this.objectUrl = URL.createObjectURL(blob);
          this.img.nativeElement.src = this.objectUrl;
          this.loaded = true;
        },
        error: () => (this.img.nativeElement.alt = 'Image could not be loaded'),
      });
    });
  }

  /** The blob: URL currently shown (e.g. to open the full image in a new tab). */
  get currentUrl(): string | null {
    return this.objectUrl;
  }

  ngOnDestroy(): void {
    this.release();
  }

  private release(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }
}
