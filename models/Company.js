const mongoose = require('mongoose');

const companyCategories = ['MNC', 'Indian IT Company', 'Startup', 'Product-Based Company', 'Software Development Company'];

const companySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    nameNormalized: { type: String, trim: true, lowercase: true },
    category: { type: String, enum: companyCategories, default: 'Software Development Company' },
    logo: { type: String, default: '' },
    industry: { type: String, trim: true, default: '' },
    website: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '', maxlength: 4000 },
    location: { type: String, trim: true, default: '' },
    contactName: { type: String, trim: true, default: '' },
    contactEmail: { type: String, trim: true, default: '' },
    contactPhone: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

companySchema.index({ nameNormalized: 1 }, { unique: true, sparse: true });
companySchema.index({ name: 1 });
companySchema.index({ category: 1, name: 1 });

companySchema.pre('validate', function normalizeCompanyName() {
  if (this.name) this.nameNormalized = this.name.trim().replace(/\s+/g, ' ').toLowerCase();
});

module.exports = mongoose.model('Company', companySchema);
module.exports.companyCategories = companyCategories;
