import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService, Application, Page, STATUSES, Status, errorMessage, isOverdue } from '../api.service';
import { UiService } from '../ui.service';

@Component({
  selector: 'app-applications',
  imports: [DatePipe],
  templateUrl: './applications.html',
})
export class ApplicationsPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private router = inject(Router);

  // query params bound via withComponentInputBinding()
  search = input<string>('');
  status = input<string>('');
  followUp = input<string>('');
  sort = input<string>('-appliedDate');
  page = input<string>('1');

  statuses = STATUSES;
  columns: [string, string][] = [['company', 'Company'], ['appliedDate', 'Applied'], ['status', 'Status'], ['followUpDate', 'Follow-up']];
  data = signal<Page<Application>>({ items: [], total: 0, page: 1, limit: 25, pages: 1 });
  loading = signal(true);
  error = signal('');
  private reload = signal(0);
  private searchInput = new Subject<string>();

  pageNum = computed(() => Number(this.page() || 1));
  query = computed(() => ({
    search: this.search() || '', status: this.status() || '', followUp: this.followUp() || '',
    sort: this.sort() || '-appliedDate', page: this.pageNum(), limit: 25,
  }));
  exportUrl = computed(() => this.api.exportUrl({ search: this.search() || '', status: this.status() || '', followUp: this.followUp() || '' }));
  isOverdue = isOverdue;

  constructor() {
    effect(() => {
      const q = this.query();
      this.reload();
      this.api.changed();
      this.loading.set(true);
      this.api.list(q).subscribe({
        next: (d) => { this.data.set(d); this.error.set(''); this.loading.set(false); },
        error: (e) => { this.error.set(errorMessage(e)); this.loading.set(false); },
      });
    });
    this.searchInput.pipe(debounceTime(300), takeUntilDestroyed()).subscribe((search) => this.update({ search }));
  }

  update(patch: Record<string, string>) {
    const qp: Record<string, string | null> = {};
    Object.entries(patch).forEach(([k, v]) => (qp[k] = v || null));
    if (!('page' in patch)) qp['page'] = null;
    this.router.navigate([], { queryParams: qp, queryParamsHandling: 'merge', replaceUrl: true });
  }

  onSearch(value: string) { this.searchInput.next(value); }

  toggleSort(key: string) { this.update({ sort: this.sort() === `-${key}` ? key : `-${key}` }); }
  arrow(key: string) { return this.sort() === key ? ' ↑' : this.sort() === `-${key}` || (key === 'appliedDate' && !this.sort()) ? ' ↓' : ''; }

  changeStatus(a: Application, status: string) {
    this.api.update(a._id!, { status: status as Status }).subscribe({
      next: () => { this.ui.notify(`${a.company}: ${status}`); this.reload.update((n) => n + 1); },
      error: (e) => this.ui.notify(errorMessage(e)),
    });
  }

  edit(a: Application) { this.ui.openForm(a); }

  remove(a: Application) {
    if (!confirm(`Delete ${a.company} - ${a.role}?`)) return;
    this.api.remove(a._id!).subscribe(() => { this.ui.notify('Deleted'); this.reload.update((n) => n + 1); });
  }
}
