import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

export const STATUSES = ['Applied', 'Replied', 'Interview', 'Offer', 'Rejected', 'Ghosted', 'Withdrawn'] as const;
export type Status = (typeof STATUSES)[number];

export interface Application {
  _id?: string;
  company: string;
  role: string;
  location?: string;
  source?: string;
  jobLink?: string;
  appliedDate: string;
  status: Status;
  followUpDate?: string | null;
  contactName?: string;
  contactEmail?: string;
  salary?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Page<T> { items: T[]; total: number; page: number; limit: number; pages: number; }

export interface Stats {
  total: number; replied: number; noReply: number; replyRate: number; interviews: number;
  interviewRate: number; offers: number; thisWeek: number; active: number;
  byStatus: Record<Status, number>;
  bySource: { source: string; count: number; replied: number }[];
  byMonth: { month: string; count: number }[];
  followUps: { overdueCount: number; overdue: Application[]; upcoming: Application[]; dueToday: number };
}

export type ListQuery = Partial<Record<'search' | 'status' | 'followUp' | 'sort' | 'page' | 'limit', string | number>>;

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  /** Bumped after any create/update/delete so pages can reload. */
  readonly changed = signal(0);

  private params(q: ListQuery): HttpParams {
    let p = new HttpParams();
    Object.entries(q).forEach(([k, v]) => { if (v !== '' && v != null) p = p.set(k, String(v)); });
    return p;
  }

  list(q: ListQuery): Observable<Page<Application>> {
    return this.http.get<Page<Application>>(`${this.base}/applications`, { params: this.params(q) });
  }
  stats(): Observable<Stats> { return this.http.get<Stats>(`${this.base}/stats`); }
  create(a: Partial<Application>) { return this.http.post<Application>(`${this.base}/applications`, a); }
  update(id: string, a: Partial<Application>) { return this.http.put<Application>(`${this.base}/applications/${id}`, a); }
  remove(id: string) { return this.http.delete(`${this.base}/applications/${id}`); }
  exportUrl(q: ListQuery): string { return `${this.base}/applications/export.csv?${this.params(q).toString()}`; }
}

export const todayStr = () => new Date().toISOString().slice(0, 10);
export const toInputDate = (d?: string | null) => (d ? new Date(d).toISOString().slice(0, 10) : '');
export const isOverdue = (a: Application) =>
  !!a.followUpDate && ['Applied', 'Replied', 'Interview'].includes(a.status) && toInputDate(a.followUpDate) < todayStr();
export const errorMessage = (e: any): string => e?.error?.message || e?.message || 'Request failed';
