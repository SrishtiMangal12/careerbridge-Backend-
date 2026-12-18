require('dotenv').config();

const mongoose = require('mongoose');
const Company = require('../models/Company');
const { connectDatabase, disconnectDatabase } = require('../config/database');

const companies = [
  ['TCS', 'MNC'], ['Infosys', 'MNC'], ['Wipro', 'MNC'], ['HCL Technologies', 'MNC'], ['Accenture', 'MNC'],
  ['Cognizant', 'MNC'], ['Capgemini', 'MNC'], ['Tech Mahindra', 'MNC'], ['IBM', 'MNC'], ['LTIMindtree', 'MNC'],
  ['Persistent Systems', 'Indian IT Company'], ['Mphasis', 'Indian IT Company'], ['Hexaware', 'Indian IT Company'],
  ['Coforge', 'Indian IT Company'], ['Birlasoft', 'Indian IT Company'], ['Zensar Technologies', 'Indian IT Company'],
  ['KPIT Technologies', 'Indian IT Company'], ['Sonata Software', 'Indian IT Company'], ['Cyient', 'Indian IT Company'],
  ['Newgen Software', 'Indian IT Company'],
  ['Razorpay', 'Startup'], ['CRED', 'Startup'], ['Meesho', 'Startup'], ['Groww', 'Product-Based Company'],
  ['Zomato', 'Product-Based Company'], ['Swiggy', 'Product-Based Company'], ['Paytm', 'Product-Based Company'],
  ['Freshworks', 'Product-Based Company'], ['BrowserStack', 'Product-Based Company'], ['Urban Company', 'Startup'],
  ['PinBlooms Technologies', 'Software Development Company'], ['GirnarSoft', 'Software Development Company'],
  ['Appcino Technologies', 'Software Development Company'], ['Metacube Software', 'Software Development Company'],
  ['Cyntexa', 'Software Development Company'], ['Dotsquares', 'Software Development Company'], ['A3logics', 'Software Development Company'],
  ['Celebal Technologies', 'Software Development Company'], ['Konstant Infosolutions', 'Software Development Company'],
  ['Daffodil Software', 'Software Development Company'],
];

async function seedCompanies() {
  let inserted = 0;
  let preserved = 0;

  for (const [name, category] of companies) {
    const normalizedName = name.trim().toLowerCase().replace(/\s+/g, ' ');
    const existing = await Company.findOne({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
    if (existing) {
      preserved += 1;
      continue;
    }
    await Company.findOneAndUpdate(
      { nameNormalized: normalizedName },
      { $setOnInsert: { name, nameNormalized: normalizedName, category, industry: category, description: 'Sample company for college placement and internship tracking.' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    inserted += 1;
  }

  return { inserted, preserved, totalSeedList: companies.length };
}

async function runStandalone() {
  await connectDatabase();
  const result = await seedCompanies();
  console.log(`Company seeding complete: ${result.inserted} inserted, ${result.preserved} already existed, ${result.totalSeedList} configured.`);
}

if (require.main === module) {
  runStandalone()
    .catch((error) => { console.error('[company seed]', error); process.exitCode = 1; })
    .finally(async () => { if (mongoose.connection.readyState !== 0) await disconnectDatabase(); });
}

module.exports = { seedCompanies, companies };