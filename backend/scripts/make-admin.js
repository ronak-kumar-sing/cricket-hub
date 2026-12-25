// Promote an existing account to admin: npm run make-admin -- you@example.com
// Admin cannot be chosen at sign-up, so this needs access to the database.
require('dotenv').config();
const mongoose = require('mongoose');
const { User } = require('../models');

const main = async () => {
  const email = process.argv[2]?.trim().toLowerCase();
  const { MONGO_URL, DB_NAME = 'cricket_league' } = process.env;
  if (!email || !MONGO_URL) {
    console.error('Usage: MONGO_URL=... npm run make-admin -- <email>');
    process.exit(1);
  }

  await mongoose.connect(`${MONGO_URL}/${DB_NAME}`);
  const { matchedCount } = await User.updateOne({ email }, { $set: { role: 'admin' } });
  console.log(matchedCount ? `${email} is now an admin` : `No account found for ${email}`);
  await mongoose.disconnect();
  process.exit(matchedCount ? 0 : 1);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
