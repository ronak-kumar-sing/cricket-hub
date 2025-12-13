const mongoose = require('mongoose');
const { Team, Player } = require('./models');
require('dotenv').config();

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/cricket_league';

// IPL Teams with their details
const IPL_TEAMS = [
  {
    team_id: 'ipl_mi',
    name: 'Mumbai Indians',
    short_name: 'MI',
    primary_color: '#004BA0',
    secondary_color: '#D4AF37',
    home_ground: 'Wankhede Stadium, Mumbai',
    manager_id: null
  },
  {
    team_id: 'ipl_csk',
    name: 'Chennai Super Kings',
    short_name: 'CSK',
    primary_color: '#FDB913',
    secondary_color: '#0081E9',
    home_ground: 'MA Chidambaram Stadium, Chennai',
    manager_id: null
  },
  {
    team_id: 'ipl_rcb',
    name: 'Royal Challengers Bangalore',
    short_name: 'RCB',
    primary_color: '#EC1C24',
    secondary_color: '#000000',
    home_ground: 'M. Chinnaswamy Stadium, Bangalore',
    manager_id: null
  },
  {
    team_id: 'ipl_kkr',
    name: 'Kolkata Knight Riders',
    short_name: 'KKR',
    primary_color: '#3A225D',
    secondary_color: '#D4AF37',
    home_ground: 'Eden Gardens, Kolkata',
    manager_id: null
  },
  {
    team_id: 'ipl_dc',
    name: 'Delhi Capitals',
    short_name: 'DC',
    primary_color: '#0078BC',
    secondary_color: '#EF1B23',
    home_ground: 'Arun Jaitley Stadium, Delhi',
    manager_id: null
  },
  {
    team_id: 'ipl_pbks',
    name: 'Punjab Kings',
    short_name: 'PBKS',
    primary_color: '#ED1B24',
    secondary_color: '#A7A9AC',
    home_ground: 'IS Bindra Stadium, Mohali',
    manager_id: null
  },
  {
    team_id: 'ipl_rr',
    name: 'Rajasthan Royals',
    short_name: 'RR',
    primary_color: '#EA1A85',
    secondary_color: '#254AA5',
    home_ground: 'Sawai Mansingh Stadium, Jaipur',
    manager_id: null
  },
  {
    team_id: 'ipl_srh',
    name: 'Sunrisers Hyderabad',
    short_name: 'SRH',
    primary_color: '#FF822A',
    secondary_color: '#000000',
    home_ground: 'Rajiv Gandhi Intl. Cricket Stadium, Hyderabad',
    manager_id: null
  },
  {
    team_id: 'ipl_gt',
    name: 'Gujarat Titans',
    short_name: 'GT',
    primary_color: '#1C1C1C',
    secondary_color: '#D4AF37',
    home_ground: 'Narendra Modi Stadium, Ahmedabad',
    manager_id: null
  },
  {
    team_id: 'ipl_lsg',
    name: 'Lucknow Super Giants',
    short_name: 'LSG',
    primary_color: '#A72056',
    secondary_color: '#FFCC00',
    home_ground: 'BRSABV Ekana Cricket Stadium, Lucknow',
    manager_id: null
  }
];

// IPL Players by Team
const IPL_PLAYERS = {
  'ipl_mi': [
    { name: 'Rohit Sharma', jersey_number: 45, role: 'batsman', batting_style: 'right-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Ishan Kishan', jersey_number: 23, role: 'wicket-keeper', batting_style: 'left-hand', bowling_style: '' },
    { name: 'Suryakumar Yadav', jersey_number: 63, role: 'batsman', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Tilak Varma', jersey_number: 9, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Hardik Pandya', jersey_number: 33, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Tim David', jersey_number: 20, role: 'batsman', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Jasprit Bumrah', jersey_number: 93, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Piyush Chawla', jersey_number: 7, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm leg-spin' },
    { name: 'Gerald Coetzee', jersey_number: 17, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Akash Madhwal', jersey_number: 41, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Naman Dhir', jersey_number: 88, role: 'batsman', batting_style: 'right-hand', bowling_style: '' }
  ],
  'ipl_csk': [
    { name: 'MS Dhoni', jersey_number: 7, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Ruturaj Gaikwad', jersey_number: 31, role: 'batsman', batting_style: 'right-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Devon Conway', jersey_number: 11, role: 'batsman', batting_style: 'left-hand', bowling_style: '' },
    { name: 'Shivam Dube', jersey_number: 8, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'right-arm medium' },
    { name: 'Ravindra Jadeja', jersey_number: 8, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'left-arm orthodox' },
    { name: 'Moeen Ali', jersey_number: 18, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Deepak Chahar', jersey_number: 90, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Tushar Deshpande', jersey_number: 27, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Matheesha Pathirana', jersey_number: 34, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Rachin Ravindra', jersey_number: 18, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'left-arm orthodox' },
    { name: 'Daryl Mitchell', jersey_number: 25, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm medium' }
  ],
  'ipl_rcb': [
    { name: 'Virat Kohli', jersey_number: 18, role: 'batsman', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Faf du Plessis', jersey_number: 13, role: 'batsman', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Glenn Maxwell', jersey_number: 32, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Rajat Patidar', jersey_number: 54, role: 'batsman', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Dinesh Karthik', jersey_number: 21, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Anuj Rawat', jersey_number: 80, role: 'wicket-keeper', batting_style: 'left-hand', bowling_style: '' },
    { name: 'Wanindu Hasaranga', jersey_number: 29, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm leg-spin' },
    { name: 'Harshal Patel', jersey_number: 37, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Mohammed Siraj', jersey_number: 13, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Josh Hazlewood', jersey_number: 38, role: 'bowler', batting_style: 'left-hand', bowling_style: 'right-arm fast' },
    { name: 'Karn Sharma', jersey_number: 2, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm leg-spin' }
  ],
  'ipl_kkr': [
    { name: 'Shreyas Iyer', jersey_number: 41, role: 'batsman', batting_style: 'right-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Nitish Rana', jersey_number: 27, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Venkatesh Iyer', jersey_number: 47, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'right-arm medium' },
    { name: 'Rinku Singh', jersey_number: 78, role: 'batsman', batting_style: 'left-hand', bowling_style: '' },
    { name: 'Andre Russell', jersey_number: 12, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Sunil Narine', jersey_number: 74, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Phil Salt', jersey_number: 3, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Mitchell Starc', jersey_number: 56, role: 'bowler', batting_style: 'left-hand', bowling_style: 'left-arm fast' },
    { name: 'Varun Chakravarthy', jersey_number: 29, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Harshit Rana', jersey_number: 23, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Ramandeep Singh', jersey_number: 33, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm medium' }
  ],
  'ipl_dc': [
    { name: 'David Warner', jersey_number: 31, role: 'batsman', batting_style: 'left-hand', bowling_style: 'right-arm leg-spin' },
    { name: 'Jake Fraser-McGurk', jersey_number: 5, role: 'batsman', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Rishabh Pant', jersey_number: 17, role: 'wicket-keeper', batting_style: 'left-hand', bowling_style: '' },
    { name: 'Tristan Stubbs', jersey_number: 34, role: 'batsman', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Axar Patel', jersey_number: 20, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'left-arm orthodox' },
    { name: 'Mitchell Marsh', jersey_number: 8, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Kuldeep Yadav', jersey_number: 23, role: 'bowler', batting_style: 'left-hand', bowling_style: 'left-arm chinaman' },
    { name: 'Anrich Nortje', jersey_number: 97, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Ishant Sharma', jersey_number: 29, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Mukesh Kumar', jersey_number: 47, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Khaleel Ahmed', jersey_number: 37, role: 'bowler', batting_style: 'right-hand', bowling_style: 'left-arm fast' }
  ],
  'ipl_pbks': [
    { name: 'Shikhar Dhawan', jersey_number: 25, role: 'batsman', batting_style: 'left-hand', bowling_style: '' },
    { name: 'Prabhsimran Singh', jersey_number: 3, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Jonny Bairstow', jersey_number: 51, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Jitesh Sharma', jersey_number: 12, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Liam Livingstone', jersey_number: 23, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm leg-spin' },
    { name: 'Sam Curran', jersey_number: 58, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'left-arm medium' },
    { name: 'Harpreet Brar', jersey_number: 13, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'left-arm orthodox' },
    { name: 'Kagiso Rabada', jersey_number: 25, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Arshdeep Singh', jersey_number: 2, role: 'bowler', batting_style: 'left-hand', bowling_style: 'left-arm fast' },
    { name: 'Nathan Ellis', jersey_number: 18, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Rahul Chahar', jersey_number: 17, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm leg-spin' }
  ],
  'ipl_rr': [
    { name: 'Sanju Samson', jersey_number: 9, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Jos Buttler', jersey_number: 63, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Yashasvi Jaiswal', jersey_number: 13, role: 'batsman', batting_style: 'left-hand', bowling_style: 'left-arm orthodox' },
    { name: 'Riyan Parag', jersey_number: 9, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Shimron Hetmyer', jersey_number: 24, role: 'batsman', batting_style: 'left-hand', bowling_style: '' },
    { name: 'Dhruv Jurel', jersey_number: 77, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Ravichandran Ashwin', jersey_number: 99, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Trent Boult', jersey_number: 18, role: 'bowler', batting_style: 'right-hand', bowling_style: 'left-arm fast' },
    { name: 'Yuzvendra Chahal', jersey_number: 3, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm leg-spin' },
    { name: 'Sandeep Sharma', jersey_number: 14, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Avesh Khan', jersey_number: 97, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' }
  ],
  'ipl_srh': [
    { name: 'Pat Cummins', jersey_number: 30, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Travis Head', jersey_number: 5, role: 'batsman', batting_style: 'left-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Abhishek Sharma', jersey_number: 4, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'left-arm orthodox' },
    { name: 'Heinrich Klaasen', jersey_number: 20, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Aiden Markram', jersey_number: 26, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Rahul Tripathi', jersey_number: 14, role: 'batsman', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Abdul Samad', jersey_number: 71, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm leg-spin' },
    { name: 'Bhuvneshwar Kumar', jersey_number: 15, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'T Natarajan', jersey_number: 69, role: 'bowler', batting_style: 'left-hand', bowling_style: 'left-arm medium' },
    { name: 'Jaydev Unadkat', jersey_number: 23, role: 'bowler', batting_style: 'left-hand', bowling_style: 'left-arm medium' },
    { name: 'Mayank Markande', jersey_number: 99, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm leg-spin' }
  ],
  'ipl_gt': [
    { name: 'Shubman Gill', jersey_number: 77, role: 'batsman', batting_style: 'right-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Wriddhiman Saha', jersey_number: 9, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Sai Sudharsan', jersey_number: 14, role: 'batsman', batting_style: 'left-hand', bowling_style: '' },
    { name: 'David Miller', jersey_number: 12, role: 'batsman', batting_style: 'left-hand', bowling_style: '' },
    { name: 'Rahul Tewatia', jersey_number: 27, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'right-arm leg-spin' },
    { name: 'Rashid Khan', jersey_number: 19, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm leg-spin' },
    { name: 'Vijay Shankar', jersey_number: 6, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Mohammed Shami', jersey_number: 11, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Noor Ahmad', jersey_number: 98, role: 'bowler', batting_style: 'right-hand', bowling_style: 'left-arm chinaman' },
    { name: 'Mohit Sharma', jersey_number: 25, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Umesh Yadav', jersey_number: 9, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' }
  ],
  'ipl_lsg': [
    { name: 'KL Rahul', jersey_number: 1, role: 'wicket-keeper', batting_style: 'right-hand', bowling_style: '' },
    { name: 'Quinton de Kock', jersey_number: 12, role: 'wicket-keeper', batting_style: 'left-hand', bowling_style: '' },
    { name: 'Devdutt Padikkal', jersey_number: 7, role: 'batsman', batting_style: 'left-hand', bowling_style: 'left-arm orthodox' },
    { name: 'Nicholas Pooran', jersey_number: 19, role: 'wicket-keeper', batting_style: 'left-hand', bowling_style: '' },
    { name: 'Marcus Stoinis', jersey_number: 17, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm medium' },
    { name: 'Krunal Pandya', jersey_number: 44, role: 'all-rounder', batting_style: 'left-hand', bowling_style: 'left-arm orthodox' },
    { name: 'Deepak Hooda', jersey_number: 34, role: 'all-rounder', batting_style: 'right-hand', bowling_style: 'right-arm off-spin' },
    { name: 'Ravi Bishnoi', jersey_number: 25, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm leg-spin' },
    { name: 'Mark Wood', jersey_number: 33, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Naveen-ul-Haq', jersey_number: 40, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm fast' },
    { name: 'Yash Thakur', jersey_number: 66, role: 'bowler', batting_style: 'right-hand', bowling_style: 'right-arm medium' }
  ]
};

async function seedIPL() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB');

    // Seed Teams
    console.log('\n📦 Seeding IPL Teams...');
    for (const team of IPL_TEAMS) {
      await Team.findOneAndUpdate(
        { team_id: team.team_id },
        team,
        { upsert: true, new: true }
      );
      console.log(`  ✓ ${team.name}`);
    }
    console.log(`\n✅ ${IPL_TEAMS.length} IPL teams seeded`);

    // Seed Players
    console.log('\n📦 Seeding IPL Players...');
    let totalPlayers = 0;
    for (const [teamId, players] of Object.entries(IPL_PLAYERS)) {
      const team = IPL_TEAMS.find(t => t.team_id === teamId);
      console.log(`\n  ${team.name}:`);
      
      for (const player of players) {
        const playerId = `${teamId}_${player.name.toLowerCase().replace(/\s+/g, '_')}`;
        await Player.findOneAndUpdate(
          { player_id: playerId },
          {
            player_id: playerId,
            team_id: teamId,
            ...player
          },
          { upsert: true, new: true }
        );
        console.log(`    ✓ ${player.name} (#${player.jersey_number})`);
        totalPlayers++;
      }
    }
    console.log(`\n✅ ${totalPlayers} IPL players seeded`);

    console.log('\n🎉 IPL data seeding complete!');
    console.log('\n📊 Summary:');
    console.log(`   Teams: ${IPL_TEAMS.length}`);
    console.log(`   Players: ${totalPlayers}`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding IPL data:', error);
    process.exit(1);
  }
}

seedIPL();
