require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { User, Session, Team, Player, Tournament, TournamentMatch, ChatMessage, Prediction } = require('./models');

const MONGO_URL = process.env.MONGO_URL;
const DB_NAME = process.env.DB_NAME || 'cricket_league';

// Seed data for admin and team manager
const ADMIN_EMAIL = 'admin@cricketleague.com';
const ADMIN_PASSWORD = 'Admin@123';

const MANAGER_EMAIL = 'manager@cricketleague.com';
const MANAGER_PASSWORD = 'Manager@123';

async function seedDatabase() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(`${MONGO_URL}/${DB_NAME}`);
    console.log('Connected to MongoDB');

    // Clear all collections
    console.log('\n🗑️  Clearing all collections...');
    await User.deleteMany({});
    await Session.deleteMany({});
    await Team.deleteMany({});
    await Player.deleteMany({});
    await Tournament.deleteMany({});
    await TournamentMatch.deleteMany({});
    await ChatMessage.deleteMany({});
    await Prediction.deleteMany({});
    console.log('✅ All collections cleared');

    // Create Admin User
    console.log('\n👤 Creating Admin User...');
    const adminPasswordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    const adminId = uuidv4();
    
    const admin = await User.create({
      user_id: adminId,
      email: ADMIN_EMAIL,
      name: 'System Administrator',
      password_hash: adminPasswordHash,
      role: 'admin',
      picture: 'https://ui-avatars.com/api/?name=Admin&background=4ade80&color=fff',
      created_at: new Date()
    });
    
    console.log('✅ Admin created successfully');
    console.log(`   Email: ${ADMIN_EMAIL}`);
    console.log(`   Password: ${ADMIN_PASSWORD}`);

    // Create Team Manager User
    console.log('\n👤 Creating Team Manager User...');
    const managerPasswordHash = await bcrypt.hash(MANAGER_PASSWORD, 10);
    const managerId = uuidv4();
    
    const manager = await User.create({
      user_id: managerId,
      email: MANAGER_EMAIL,
      name: 'Team Manager',
      password_hash: managerPasswordHash,
      role: 'manager',
      picture: 'https://ui-avatars.com/api/?name=Manager&background=3b82f6&color=fff',
      created_at: new Date()
    });
    
    console.log('✅ Team Manager created successfully');
    console.log(`   Email: ${MANAGER_EMAIL}`);
    console.log(`   Password: ${MANAGER_PASSWORD}`);

    // Create a sample team for the manager
    console.log('\n🏏 Creating sample team...');
    const teamId = uuidv4();
    
    const team = await Team.create({
      team_id: teamId,
      name: 'Sample Cricket Team',
      short_name: 'SCT',
      logo_url: 'https://ui-avatars.com/api/?name=SCT&background=4ade80&color=fff',
      primary_color: '#4ade80',
      secondary_color: '#18181b',
      home_ground: 'Sample Stadium',
      manager_id: managerId,
      created_at: new Date()
    });

    // Update manager with team_id
    await User.findOneAndUpdate(
      { user_id: managerId },
      { team_id: teamId }
    );
    
    console.log('✅ Sample team created successfully');
    console.log(`   Team Name: ${team.name}`);
    console.log(`   Team Manager: ${manager.name}`);

    console.log('\n✨ Database seeded successfully!');
    console.log('\n📝 Login Credentials:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('\n🔐 ADMIN ACCOUNT:');
    console.log(`   Email:    ${ADMIN_EMAIL}`);
    console.log(`   Password: ${ADMIN_PASSWORD}`);
    console.log('\n🔐 TEAM MANAGER ACCOUNT:');
    console.log(`   Email:    ${MANAGER_EMAIL}`);
    console.log(`   Password: ${MANAGER_PASSWORD}`);
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  } catch (error) {
    console.error('❌ Seed error:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ Database connection closed');
    process.exit(0);
  }
}

// Run the seed function
seedDatabase();
