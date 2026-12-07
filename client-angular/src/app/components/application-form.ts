import { Component, HostListener, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService, Application, STATUSES, errorMessage, toInputDate, todayStr } from '../api.service';
import { UiService } from '../ui.service';

@Component({
  selector: 'app-application-form',
  imports: [ReactiveFormsModule],
  templateUrl: './application-form.html',
})
export class ApplicationForm implements OnInit {
  application = input<Application | null | undefined>(null);

  private api = inject(ApiService);
  private ui = inject(UiService);
  private fb = inject(FormBuilder);

  statuses = STATUSES;
  sources = ['LinkedIn', 'Naukri', 'Indeed', 'Company Website', 'Referral', 'Internshala', 'Wellfound', 'Other'];
  error = signal('');
  saving = signal(false);

  form = this.fb.nonNullable.group({
    company: ['', Validators.required],
    role: ['', Validators.required],
    appliedDate: [todayStr(), Validators.required],
    status: ['Applied'],
    followUpDate: [''],
    source: [''],
    location: [''],
    salary: [''],
    contactName: [''],
    contactEmail: ['', Validators.email],
    jobLink: [''],
    notes: [''],
  });

  ngOnInit() {
    const a = this.application();
    if (a) {
      this.form.patchValue({
        ...a,
        location: a.location ?? '', source: a.source ?? '', salary: a.salary ?? '',
        contactName: a.contactName ?? '', contactEmail: a.contactEmail ?? '', jobLink: a.jobLink ?? '', notes: a.notes ?? '',
        appliedDate: toInputDate(a.appliedDate),
        followUpDate: toInputDate(a.followUpDate),
      });
    } else {
      const d = new Date(todayStr());
      d.setUTCDate(d.getUTCDate() + 7);
      this.form.patchValue({ followUpDate: d.toISOString().slice(0, 10) });
    }
  }

  @HostListener('document:keydown.escape') close() { this.ui.closeForm(); }

  backdrop(e: MouseEvent) { if (e.target === e.currentTarget) this.close(); }

  save() {
    if (this.form.invalid) { this.form.markAllAsTouched(); this.error.set('Please fill company, role and applied date.'); return; }
    this.saving.set(true);
    this.error.set('');
    const v = this.form.getRawValue();
    const body = { ...v, followUpDate: v.followUpDate || null } as Partial<Application>;
    const a = this.application();
    const req = a?._id ? this.api.update(a._id, body) : this.api.create(body);
    req.subscribe({
      next: () => {
        this.saving.set(false);
        this.ui.closeForm();
        this.ui.notify(a ? 'Saved' : 'Application added');
        this.api.changed.update((n) => n + 1);
      },
      error: (e) => { this.saving.set(false); this.error.set(errorMessage(e)); },
    });
  }
}
