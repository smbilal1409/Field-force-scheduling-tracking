import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { applyServerErrors, problemMessage } from '../../../core/api/problem';
import { Customer, Site } from '../../../core/models/customer';
import { fieldError } from '../../../shared/forms/field-error';
import { LatLng, MapPicker } from '../../../shared/map/map-picker';
import { CustomersApi, SitesApi } from '../customers/customers.api';

export interface SiteFormData {
  site: Site | null;          // null = create
  customerId?: number;        // preselect (and lock) the customer, e.g. from the customer page
}

@Component({
  selector: 'app-site-form-dialog',
  imports: [
    ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule,
    MatIconModule, MatProgressSpinnerModule, MapPicker,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.site ? 'Edit site' : 'Add a site' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content class="grid">
        @if (banner(); as m) { <div class="banner span" role="alert"><mat-icon>error_outline</mat-icon>{{ m }}</div> }

        <div class="fields">
          <mat-form-field>
            <mat-label>Customer</mat-label>
            <mat-select formControlName="customerId">
              @for (c of customers(); track c.id) { <mat-option [value]="c.id">{{ c.name }}</mat-option> }
            </mat-select>
            @if (customersFailed()) { <mat-hint class="warn">Could not load customers.</mat-hint> }
            <mat-error>{{ err('customerId') }}</mat-error>
          </mat-form-field>

          <mat-form-field>
            <mat-label>Site name</mat-label>
            <input matInput formControlName="name" placeholder="e.g. Head Office, Tower A" maxlength="150" />
            <mat-error>{{ err('name') }}</mat-error>
          </mat-form-field>

          <mat-form-field>
            <mat-label>Address</mat-label>
            <input matInput formControlName="addressLine" maxlength="255" />
            <mat-error>{{ err('addressLine') }}</mat-error>
          </mat-form-field>

          <mat-form-field>
            <mat-label>City</mat-label>
            <input matInput formControlName="city" maxlength="100" />
            <mat-error>{{ err('city') }}</mat-error>
          </mat-form-field>

          <div class="row">
            <mat-form-field>
              <mat-label>Latitude</mat-label>
              <input matInput formControlName="latitude" type="number" step="0.000001" inputmode="decimal" />
              <mat-error>{{ err('latitude') || 'Pick the location on the map.' }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Longitude</mat-label>
              <input matInput formControlName="longitude" type="number" step="0.000001" inputmode="decimal" />
              <mat-error>{{ err('longitude') || 'Pick the location on the map.' }}</mat-error>
            </mat-form-field>
          </div>

          <mat-form-field>
            <mat-label>Access notes (optional)</mat-label>
            <textarea matInput formControlName="accessNotes" rows="2" maxlength="500"
                      placeholder="Gate code, parking, who to ask for…"></textarea>
            <mat-error>{{ err('accessNotes') }}</mat-error>
          </mat-form-field>
        </div>

        <div class="map">
          <app-map-picker [value]="position()" (picked)="onPicked($event)" />
        </div>
      </mat-dialog-content>

      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="saving()">Cancel</button>
        <button mat-flat-button type="submit" class="submit" [disabled]="saving()">
          @if (saving()) { <mat-spinner diameter="18" /> } @else { {{ data.site ? 'Save changes' : 'Add site' }} }
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: var(--ff-space-5); padding-top: var(--ff-space-2) !important; }
    @media (max-width: 799.98px) { .grid { grid-template-columns: 1fr; } }
    .span { grid-column: 1 / -1; }
    .fields { display: grid; gap: var(--ff-space-1); align-content: start; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: var(--ff-space-3); }
    mat-form-field { width: 100%; }
    .warn { color: var(--ff-warn); }
    .banner { display: flex; gap: var(--ff-space-2); align-items: center; padding: var(--ff-space-3); border-radius: var(--ff-radius-control); background: var(--ff-danger-soft); color: var(--ff-warn); }
    .submit { min-width: 120px; } .submit mat-spinner { margin: 0 auto; }
  `,
})
export class SiteFormDialog implements OnInit {
  protected readonly data = inject<SiteFormData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<SiteFormDialog, Site>);
  private readonly sitesApi = inject(SitesApi);
  private readonly customersApi = inject(CustomersApi);

  protected readonly customers = signal<Customer[]>([]);
  protected readonly customersFailed = signal(false);
  protected readonly saving = signal(false);
  protected readonly banner = signal<string | null>(null);

  private readonly s = this.data.site;
  protected readonly form = inject(FormBuilder).group({
    customerId: [this.s?.customerId ?? this.data.customerId ?? (null as number | null), [Validators.required]],
    name: [this.s?.name ?? '', [Validators.required, Validators.maxLength(150)]],
    addressLine: [this.s?.addressLine ?? '', [Validators.required, Validators.maxLength(255)]],
    city: [this.s?.city ?? 'Lahore', [Validators.required, Validators.maxLength(100)]],
    latitude: [this.s?.latitude ?? (null as number | null), [Validators.required, Validators.min(-90), Validators.max(90)]],
    longitude: [this.s?.longitude ?? (null as number | null), [Validators.required, Validators.min(-180), Validators.max(180)]],
    accessNotes: [this.s?.accessNotes ?? '', [Validators.maxLength(500)]],
  });

  // lat/lng typed by hand also move the pin
  private readonly lat = toSignal(this.form.controls.latitude.valueChanges, { initialValue: this.form.controls.latitude.value });
  private readonly lng = toSignal(this.form.controls.longitude.valueChanges, { initialValue: this.form.controls.longitude.value });
  protected readonly position = computed<LatLng | null>(() => {
    const lat = Number(this.lat());
    const lng = Number(this.lng());
    const valid = this.lat() !== null && this.lng() !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    return valid ? { lat, lng } : null;
  });

  ngOnInit(): void {
    if (this.data.customerId && !this.s) this.form.controls.customerId.disable();
    this.customersApi.list({ active: true, pageSize: 100 }).subscribe({
      next: (res) => {
        // when editing a site of a now-deactivated customer, keep that customer in the list
        const list = res.items;
        if (this.s && !list.some((c) => c.id === this.s!.customerId)) {
          list.unshift({ id: this.s.customerId, name: this.s.customerName } as Customer);
        }
        this.customers.set(list);
      },
      error: () => this.customersFailed.set(true),
    });
  }

  protected onPicked(p: LatLng): void {
    this.form.patchValue({ latitude: p.lat, longitude: p.lng });
    this.form.controls.latitude.markAsDirty();
  }

  protected err(name: string): string {
    return fieldError(this.form.get(name));
  }

  protected save(): void {
    this.banner.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const body = {
      customerId: v.customerId!,
      name: v.name!.trim(),
      addressLine: v.addressLine!.trim(),
      city: v.city!.trim(),
      latitude: Number(v.latitude),
      longitude: Number(v.longitude),
      accessNotes: v.accessNotes?.trim() || null,
    };
    this.saving.set(true);
    (this.s ? this.sitesApi.update(this.s.id, body) : this.sitesApi.create(body)).subscribe({
      next: (site) => this.ref.close(site),
      error: (e: unknown) => {
        this.saving.set(false);
        const other = e instanceof HttpErrorResponse && e.status === 400 ? applyServerErrors(this.form, e) : [problemMessage(e)];
        if (other.length) this.banner.set(other.join(' '));
      },
    });
  }
}
