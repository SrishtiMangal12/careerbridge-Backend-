const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, required: true, maxlength: 120 },
    description: { type: String, trim: true, default: '', maxlength: 1000 },
    link: { type: String, trim: true, default: '' },
    technologies: [{ type: String, trim: true }],
  },
  { _id: true }
);

const certificationSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, maxlength: 120 },
    issuer: { type: String, trim: true, default: '' },
    year: { type: Number },
    link: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const studentProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    enrollmentNumber: { type: String, trim: true, unique: true, sparse: true },
    college: { type: String, trim: true, default: '' },
    course: { type: String, trim: true, default: '' },
    branch: { type: String, trim: true, default: '' },
    semester: { type: Number, min: 1, max: 12 },
    graduationYear: { type: Number, min: 2000, max: 2100 },
    activeBacklogs: { type: Number, min: 0 },
    totalBacklogs: { type: Number, min: 0 },
    technicalSkills: [{ type: String, trim: true }],
    softSkills: [{ type: String, trim: true }],
    projects: [projectSchema],
    certifications: [certificationSchema],
    linkedin: { type: String, trim: true, default: '' },
    github: { type: String, trim: true, default: '' },
    portfolio: { type: String, trim: true, default: '' },
    resume: {
      originalName: { type: String, default: '' },
      storedName: { type: String, default: '' },
      mimeType: { type: String, default: '' },
      size: { type: Number, default: 0 },
      uploadedAt: { type: Date },
    },
    pendingSkillSuggestions: [{ type: String, trim: true }],
    skillsConfirmedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('StudentProfile', studentProfileSchema);
