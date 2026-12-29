require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');

const demoUsers = [
  {
    fullName: 'Maria Santos',
    email: 'admin@barangaytrack.ph',
    password: 'Password123!',
    role: 'admin',
    purok: 'Barangay Hall',
    phone: '09170000001',
  },
  {
    fullName: 'Juan Dela Cruz',
    email: 'juan@resident.ph',
    password: 'Password123!',
    role: 'resident',
    purok: 'Purok 2',
    phone: '09170000002',
  },
];

async function seedDemoUsers() {
  for (const demo of demoUsers) {
    const exists = await User.findOne({ email: demo.email });
    if (exists) {
      console.log(`Skipped: ${demo.email} already exists`);
      continue;
    }
    const password = await bcrypt.hash(demo.password, 10);
    await User.create({ ...demo, password });
    console.log(`Created ${demo.role}: ${demo.email} / ${demo.password}`);
  }
}

async function runSeedScript() {
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI is missing. Add it to backend/.env first.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');
  await seedDemoUsers();
  await mongoose.disconnect();
  console.log('Seeding finished');
}

if (require.main === module) {
  runSeedScript().catch(async (err) => {
    console.error('Seeding failed:', err);
    await mongoose.disconnect();
    process.exit(1);
  });
}

module.exports = { seedDemoUsers };
