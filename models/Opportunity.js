const mongoose = require('mongoose');

const opportunitySchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true, default: '', maxlength: 8000 },
    type: { type: String, enum: ['placement', 'internship'], required: true },
    location: { type: String, trim: true, default: '' },
    workMode: { type: String, enum: ['onsite', 'remote', 'hybrid'], default: 'onsite' },
    packageCTC: { type: Number, min: 0 },
    stipend: { type: Number, min: 0 },
    requiredSkills: [{ type: String, trim: true }],
    eligibleCourses: [{ type: String, trim: true }],
    eligibleBranches: [{ type: String, trim: true }],
    maxActiveBacklogs: { type: Number, min: 0 },
    graduationYears: [{ type: Number }],
    deadline: { type: Date, required: true },
    vacancies: { type: Number, min: 1, default: 1 },
    selectionProcess: { type: String, trim: true, default: '', maxlength: 2000 },
    additionalCriteria: { type: String, trim: true, default: '', maxlength: 2000 },
    status: { type: String, enum: ['draft', 'published', 'closed'], default: 'draft' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

opportunitySchema.index({ status: 1, deadline: 1 });
opportunitySchema.index({ type: 1, status: 1 });

module.exports = mongoose.model('Opportunity', opportunitySchema);
