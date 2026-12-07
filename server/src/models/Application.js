const mongoose = require('mongoose');

const STATUSES = ['Applied', 'Replied', 'Interview', 'Offer', 'Rejected', 'Ghosted', 'Withdrawn'];
// A status counts as "reply received" when the company answered in any way.
const REPLIED_STATUSES = ['Replied', 'Interview', 'Offer', 'Rejected'];

const applicationSchema = new mongoose.Schema(
  {
    company: { type: String, required: [true, 'Company is required'], trim: true, maxlength: 200 },
    role: { type: String, required: [true, 'Role is required'], trim: true, maxlength: 200 },
    location: { type: String, trim: true, default: '' },
    source: { type: String, trim: true, default: '' }, // LinkedIn, Naukri, Referral, Company site...
    jobLink: { type: String, trim: true, default: '' },
    appliedDate: { type: Date, required: [true, 'Applied date is required'] },
    status: { type: String, enum: { values: STATUSES, message: 'Invalid status: {VALUE}' }, default: 'Applied' },
    followUpDate: { type: Date, default: null },
    contactName: { type: String, trim: true, default: '' },
    contactEmail: { type: String, trim: true, default: '' },
    salary: { type: String, trim: true, default: '' },
    notes: { type: String, default: '', maxlength: 5000 },
  },
  { timestamps: true }
);

applicationSchema.index({ appliedDate: -1 });
applicationSchema.index({ status: 1 });
applicationSchema.index({ followUpDate: 1 });
// Used by bulk import to avoid duplicates when the same file is imported twice.
applicationSchema.index({ company: 1, role: 1, appliedDate: 1 });
applicationSchema.index({ company: 'text', role: 'text', notes: 'text', location: 'text' });

module.exports = {
  Application: mongoose.model('Application', applicationSchema),
  STATUSES,
  REPLIED_STATUSES,
};
