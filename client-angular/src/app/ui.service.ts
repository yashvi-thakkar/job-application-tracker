import { Injectable, signal } from '@angular/core';
import { Application } from './api.service';

/** App-wide UI state: the add/edit modal and the toast. */
@Injectable({ providedIn: 'root' })
export class UiService {
  readonly editing = signal<Application | null | undefined>(undefined); // undefined = closed, null = new
  readonly toast = signal('');
  private t?: ReturnType<typeof setTimeout>;

  openForm(app: Application | null = null) { this.editing.set(app); }
  closeForm() { this.editing.set(undefined); }
  notify(msg: string) {
    this.toast.set(msg);
    clearTimeout(this.t);
    this.t = setTimeout(() => this.toast.set(''), 2500);
  }
}
