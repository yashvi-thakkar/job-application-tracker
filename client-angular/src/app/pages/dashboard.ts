import { Component, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService, Stats, Status, errorMessage, todayStr } from '../api.service';
import { StatusPill } from '../components/status-pill';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DatePipe, StatusPill],
  templateUrl: './dashboard.html',
})
export class DashboardPage {
  private api = inject(ApiService);
  stats = signal<Stats | null>(null);
  error = signal('');
  today = todayStr();

  statusRows = computed(() => {
    const s = this.stats();
    if (!s) return [];
    const max = Math.max(1, ...Object.values(s.byStatus));
    return (Object.entries(s.byStatus) as [Status, number][]).map(([status, n]) => ({
      status, n, width: (n / max) * 100, pct: s.total ? Math.round((n / s.total) * 100) : 0,
    }));
  });
  monthRows = computed(() => {
    const s = this.stats();
    if (!s) return [];
    const max = Math.max(1, ...s.byMonth.map((m) => m.count));
    return s.byMonth.map((m) => {
      const [y, mo] = m.month.split('-').map(Number);
      return { ...m, height: (m.count / max) * 85, short: MONTHS[mo - 1], long: `${MONTHS[mo - 1]} ${y}` };
    });
  });
  sourceRows = computed(() => {
    const s = this.stats();
    if (!s) return [];
    const max = Math.max(1, ...s.bySource.map((x) => x.count));
    return s.bySource.map((x) => ({ ...x, width: (x.count / max) * 100 }));
  });
  followUps = computed(() => {
    const s = this.stats();
    return s ? [...s.followUps.overdue, ...s.followUps.upcoming].slice(0, 8) : [];
  });

  constructor() {
    effect(() => {
      this.api.changed(); // reload after any change
      this.api.stats().subscribe({ next: (s) => this.stats.set(s), error: (e) => this.error.set(errorMessage(e)) });
    });
  }

  isOverdue(d?: string | null) { return !!d && d.slice(0, 10) < this.today; }
}
