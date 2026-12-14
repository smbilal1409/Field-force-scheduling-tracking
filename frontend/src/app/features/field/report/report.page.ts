import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, input, numberAttribute, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { ProblemDetails, problemMessage } from '../../../core/api/problem';
import { Job } from '../../../core/models/job';
import { Outbox, FormPart, isNetworkError } from '../../../core/offline/outbox.service';
import { applyPending } from '../../../core/offline/pending-overlay';
import { NotificationService } from '../../../core/ui/notification.service';
import { downscaleImage } from '../../../core/util/image';
import { newUuid } from '../../../core/util/uuid';
import { SignaturePad } from '../../../shared/ui/signature-pad/signature-pad';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { FieldJobsApi } from '../field-jobs.api';

interface Photo {
  blob: Blob;
  preview: string; // blob: URL for the thumbnail
}

const MAX_PHOTOS = 5;

/**
 * The on-site report: what was done, 1–5 photos (camera or gallery, shrunk before upload) and the
 * customer's signature. One button sends it AND completes the job, so a bad connection has only one
 * request to retry – the server recognises a retry by the clientSubmissionId kept for this visit.
 */
@Component({
  selector: 'app-report-page',
  imports: [FormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressBarModule, StateView, SignaturePad],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="back" [routerLink]="['/field/jobs', id()]"><mat-icon>arrow_back</mat-icon> Back to job</a>

    <app-state-view [state]="state()" [error]="loadError()" (retry)="load()" loadingText="Loading…">
      @if (job(); as j) {
        <h2>Job report</h2>
        <p class="ff-muted sub">{{ j.title }} · {{ j.site.name }}</p>

        @if (submitError(); as m) { <div class="banner" role="alert"><mat-icon>error_outline</mat-icon>{{ m }}</div> }

        <!-- 1. notes -->
        <section class="ff-card step">
          <h3><span class="num">1</span> What did you do?</h3>
          <mat-form-field class="full" subscriptSizing="dynamic">
            <mat-label>Notes (optional)</mat-label>
            <textarea matInput rows="4" maxlength="4000" [ngModel]="notes()" (ngModelChange)="notes.set($event)"
                      placeholder="e.g. Replaced 8 batteries, tested the UPS for 10 minutes."></textarea>
          </mat-form-field>
        </section>

        <!-- 2. photos -->
        <section class="ff-card step" [class.step--error]="tried() && photos().length === 0">
          <h3><span class="num">2</span> Photos <span class="ff-muted count">{{ photos().length }}/{{ max }}</span></h3>
          @if (photos().length) {
            <div class="thumbs">
              @for (p of photos(); track p.preview; let i = $index) {
                <figure class="thumb">
                  <img [src]="p.preview" [alt]="'Photo ' + (i + 1)" />
                  <button type="button" class="remove" (click)="removePhoto(i)" [attr.aria-label]="'Remove photo ' + (i + 1)"><mat-icon>close</mat-icon></button>
                </figure>
              }
            </div>
          }
          @if (photos().length < max) {
            <div class="photo-actions">
              <button mat-flat-button type="button" (click)="camera.click()" [disabled]="processing()"><mat-icon>photo_camera</mat-icon> Take photo</button>
              <button mat-stroked-button type="button" (click)="gallery.click()" [disabled]="processing()"><mat-icon>photo_library</mat-icon> Gallery</button>
            </div>
          }
          @if (processing()) { <p class="ff-muted small">Preparing photo…</p> }
          @if (tried() && photos().length === 0) { <p class="err">Add at least one photo of the work.</p> }
          <input #camera type="file" accept="image/*" capture="environment" hidden (change)="addPhotos($event)" />
          <input #gallery type="file" accept="image/*" multiple hidden (change)="addPhotos($event)" />
        </section>

        <!-- 3. signature -->
        <section class="ff-card step" [class.step--error]="tried() && !signed()">
          <h3><span class="num">3</span> Customer signature</h3>
          <mat-form-field class="full" subscriptSizing="dynamic">
            <mat-label>Customer name</mat-label>
            <input matInput maxlength="120" [ngModel]="signedBy()" (ngModelChange)="signedBy.set($event)" autocomplete="off" />
          </mat-form-field>
          <app-signature-pad (changed)="signed.set($event)" />
          @if (tried() && !signed()) { <p class="err">The customer needs to sign.</p> }
        </section>

        <div class="actionbar">
          @if (uploading()) {
            <div class="progress"><mat-progress-bar mode="determinate" [value]="progress()" /><span>Sending… {{ progress() }}%</span></div>
          } @else {
            <button mat-flat-button class="send" (click)="submit(j)"><mat-icon>task_alt</mat-icon> Send report &amp; complete job</button>
          }
        </div>
      }
    </app-state-view>
  `,
  styles: `
    .back { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; color: var(--ff-primary); font-weight: 600; text-decoration: none; }
    h2 { font-size: 22px; font-weight: 600; letter-spacing: -0.01em; margin-top: var(--ff-space-1); }
    .sub { margin: 2px 0 var(--ff-space-4); }
    .banner { display: flex; gap: var(--ff-space-2); align-items: center; padding: var(--ff-space-3); border-radius: var(--ff-radius-card); background: var(--ff-danger-soft); color: var(--ff-warn); margin-bottom: var(--ff-space-3); }
    .step { padding: var(--ff-space-4); margin-bottom: var(--ff-space-3); display: grid; gap: var(--ff-space-3); }
    .step--error { border-color: var(--ff-warn); }
    h3 { display: flex; align-items: center; gap: var(--ff-space-2); font-size: 17px; font-weight: 600; margin: 0; }
    .num { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--ff-primary); color: #fff; font-size: 14px; }
    .count { margin-left: auto; font-weight: 500; font-size: 14px; }
    .full { width: 100%; }
    .thumbs { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--ff-space-2); }
    .thumb { position: relative; margin: 0; aspect-ratio: 1; border-radius: var(--ff-radius-control); overflow: hidden; background: var(--ff-bg-2); }
    .thumb img { width: 100%; height: 100%; object-fit: cover; }
    .remove { position: absolute; top: 4px; right: 4px; width: 32px; height: 32px; border: 0; border-radius: 50%; background: rgba(56,49,58,.72); color: #fff; display: grid; place-items: center; cursor: pointer; }
    .remove mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .photo-actions { display: grid; grid-template-columns: 1.3fr 1fr; gap: var(--ff-space-2); }
    .photo-actions button { height: 52px; font-size: 16px; }
    .small { font-size: 14px; margin: 0; }
    .err { color: var(--ff-warn); font-size: 14px; margin: 0; }
    .actionbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 10; padding: var(--ff-space-3) var(--ff-space-4) calc(var(--ff-space-3) + env(safe-area-inset-bottom));
                 background: color-mix(in srgb, var(--ff-surface) 88%, transparent); backdrop-filter: saturate(180%) blur(14px); -webkit-backdrop-filter: saturate(180%) blur(14px); border-top: 1px solid var(--ff-border); box-shadow: 0 -10px 30px -12px rgba(15, 23, 42, .18); }
    .send { width: 100%; height: 56px; font-size: 17px; font-weight: 600; }
    .progress { display: grid; gap: var(--ff-space-2); text-align: center; font-weight: 600; padding: var(--ff-space-2) 0; }
    @media (min-width: 680px) { .actionbar { left: 50%; transform: translateX(-50%); max-width: 640px; border-radius: 16px 16px 0 0; } }
  `,
})
export class ReportPage implements OnInit, OnDestroy {
  readonly id = input.required({ transform: numberAttribute });

  private readonly api = inject(FieldJobsApi);
  private readonly notify = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);
  private readonly pad = viewChild(SignaturePad);

  protected readonly max = MAX_PHOTOS;
  protected readonly state = signal<LoadState>('loading');
  protected readonly loadError = signal<string | null>(null);
  protected readonly job = signal<Job | null>(null);
  protected readonly notes = signal('');
  protected readonly signedBy = signal('');
  protected readonly photos = signal<Photo[]>([]);
  protected readonly signed = signal(false);
  protected readonly processing = signal(false);
  protected readonly uploading = signal(false);
  protected readonly progress = signal(0);
  protected readonly tried = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly valid = computed(() => this.photos().length > 0 && this.signed());

  /** One id per visit: pressing "Send" again after a failure is recognised by the server as the same report. */
  private readonly submissionId = newUuid();

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.photos().forEach((p) => URL.revokeObjectURL(p.preview));
  }

  load(): void {
    this.state.set('loading');
    this.api.get(this.id()).subscribe({
      next: (serverJob) => {
        const j = applyPending(serverJob, this.outbox.items()); // e.g. started while offline
        if (j.hasReport || j.status !== 'Started') {
          // nothing to report (already done, or not started) – back to the job page
          void this.router.navigate(['/field/jobs', j.id], { replaceUrl: true });
          return;
        }
        this.job.set(j);
        this.signedBy.set(j.site.contactName ?? '');
        this.state.set('ready');
      },
      error: (e) => { this.loadError.set(problemMessage(e)); this.state.set('error'); },
    });
  }

  private async queueOffline(job: Job, parts: FormPart[]): Promise<void> {
    await this.outbox.enqueue({ kind: 'report', label: `Report · ${job.title}`, jobId: job.id, url: `/api/jobs/${job.id}/report`, form: parts });
    this.notify.success('No connection – report saved on this phone. It will be sent automatically.');
    void this.router.navigate(['/field/jobs', job.id], { replaceUrl: true });
  }

  protected async addPhotos(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []).slice(0, MAX_PHOTOS - this.photos().length);
    input.value = ''; // allow picking the same file again
    if (!files.length) return;
    this.processing.set(true);
    try {
      for (const f of files) {
        const blob = await downscaleImage(f);
        this.photos.update((list) => [...list, { blob, preview: URL.createObjectURL(blob) }]);
      }
    } catch {
      this.notify.error('That file could not be read as a photo.');
    } finally {
      this.processing.set(false);
    }
  }

  protected removePhoto(index: number): void {
    const p = this.photos()[index];
    if (p) URL.revokeObjectURL(p.preview);
    this.photos.update((list) => list.filter((_, i) => i !== index));
  }

  protected async submit(job: Job): Promise<void> {
    this.tried.set(true);
    this.submitError.set(null);
    if (!this.valid()) {
      this.notify.error('Add at least one photo and the customer signature.');
      return;
    }

    // the same parts are used for the live upload and, if offline, for the stored outbox item
    const parts: FormPart[] = [
      { name: 'clientSubmissionId', value: this.submissionId },
      { name: 'complete', value: 'true' },
      ...(this.notes().trim() ? [{ name: 'notes', value: this.notes().trim() }] : []),
      ...(this.signedBy().trim() ? [{ name: 'signedByName', value: this.signedBy().trim() }] : []),
      ...this.photos().map((p, i) => ({ name: 'photos', blob: p.blob, fileName: `photo-${i + 1}.jpg` })),
      { name: 'signature', blob: await this.pad()!.toBlob(), fileName: 'signature.png' },
    ];
    const form = new FormData();
    for (const p of parts) 'blob' in p ? form.append(p.name, p.blob, p.fileName) : form.append(p.name, p.value);

    // an earlier action for this job is still queued (e.g. "start" while offline): queue behind it
    if (this.outbox.pending().some((i) => i.jobId === job.id)) {
      await this.queueOffline(job, parts);
      return;
    }

    this.uploading.set(true);
    this.progress.set(0);
    this.api.submitReport(job.id, form).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress && event.total) this.progress.set(Math.round((100 * event.loaded) / event.total));
        if (event.type === HttpEventType.Response) {
          this.notify.success('Report sent and job completed. Well done!');
          void this.router.navigate(['/field/jobs', job.id], { replaceUrl: true });
        }
      },
      error: (e: unknown) => {
        this.uploading.set(false);
        if (isNetworkError(e)) {
          void this.queueOffline(job, parts); // no signal: keep the whole report (photos included) on the phone
          return;
        }
        const p = e instanceof HttpErrorResponse ? (e.error as ProblemDetails | null) : null;
        // field errors (photos/signature) come back as one readable sentence
        this.submitError.set(p?.errors ? Object.values(p.errors).flat().join(' ') : problemMessage(e));
      },
    });
  }
}
