import { Injectable, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

/**
 * Each route sets `title: 'Dashboard'`. This sets the browser tab to "Dashboard · FieldForce"
 * and exposes the page title as a signal, so the shell toolbar always shows the current page name.
 */
@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  readonly pageTitle = signal('');

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page = this.buildTitle(snapshot) ?? '';
    this.pageTitle.set(page);
    this.title.setTitle(page ? `${page} · FieldForce` : 'FieldForce');
  }
}
