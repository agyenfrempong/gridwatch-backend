// Creates the tables and adds starter data the first time the app runs.
// This means no manual SQL is needed on Render.
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('./index');

const starterTips = [
  ['Use a surge protector for expensive appliances', 'Surge Protection',
    'When power returns after dumsor, the voltage often spikes. Plug TVs, laptops and fridges into a surge protector or voltage stabiliser, and unplug them during an outage so the spike does not hit them when light comes back.'],
  ['Wait before switching appliances back on', 'Surge Protection',
    'When power is restored, wait 5 to 10 minutes before switching on heavy appliances. The supply is often unstable in the first few minutes.'],
  ['Know your inverter load limit', 'Load Management',
    'Add up the wattage of everything you want to run on backup. Keep the total below about 80% of your inverter rating. Avoid irons, kettles and microwaves on small inverters.'],
  ['Prioritise essential loads during outages', 'Load Management',
    'Run only what you need: lights, phone charging, a fan and the Wi-Fi router. Turning off non-essentials makes your battery last hours longer.'],
  ['Do not fully drain your batteries', 'Battery Care',
    'Lead-acid inverter batteries last longest when they are not drained below about 50%. Lithium batteries handle deeper discharge but still prefer staying between 20% and 80%.'],
  ['Keep batteries cool and ventilated', 'Battery Care',
    'Heat shortens battery life. Keep inverter batteries in a shaded, ventilated spot, off the bare floor, and check water levels on flooded batteries monthly.'],
  ['Never run a generator indoors', 'Generator Safety',
    'Generators produce carbon monoxide, which has no smell and can kill. Run them outside, at least 3 metres from doors and windows, and never in a closed garage or kitchen.'],
  ['Refuel only when the generator is off and cool', 'Generator Safety',
    'Petrol spilled on a hot engine can catch fire. Switch off, let it cool for a few minutes, then refuel. Store fuel in proper containers away from the house.'],
  ['Switch to LED bulbs', 'Energy Saving',
    'LED bulbs use about 80% less power than old incandescent bulbs, so the same backup battery can light your room for much longer.'],
  ['Charge power banks while power is on', 'Energy Saving',
    'Use the hours when light is on to fully charge power banks, rechargeable lamps and laptops so you are ready for the next outage.'],
];

const sampleReports = [
  ['East Legon', 'Outage', '2-3 hours', 'Whole street is off since morning', 3],
  ['Madina', 'Low Voltage', 'Unknown', 'Lights are dim, fridge keeps tripping', 5],
  ['Kumasi - Adum', 'Power On', null, 'Power restored around 10am', 8],
  ['Tema Community 25', 'Outage', '6 hours', 'ECG says maintenance work', 1],
  ['Haatso', 'Outage', '1 hour', null, 2],
  ['East Legon', 'Power On', null, 'Back on now', 30],
];

async function initDatabase() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await db.query(schema);

  const { rows } = await db.query('SELECT COUNT(*)::int AS n FROM users');
  if (rows[0].n > 0) return; // already set up

  console.log('Empty database detected - adding starter data...');

  const adminHash = await bcrypt.hash('Admin@123', 10);
  const userHash = await bcrypt.hash('password123', 10);

  const admin = await db.query(
    `INSERT INTO users (name, email, password_hash, role, area, backup_setup)
     VALUES ('GridWatch Admin', 'admin@gridwatch.com', $1, 'admin', 'Accra', 'Solar') RETURNING id`,
    [adminHash]
  );
  const user = await db.query(
    `INSERT INTO users (name, email, password_hash, role, area, backup_setup)
     VALUES ('Test User', 'testuser@example.com', $1, 'user', 'East Legon', 'Inverter') RETURNING id`,
    [userHash]
  );
  const adminId = admin.rows[0].id;
  const userId = user.rows[0].id;

  for (const [title, category, content] of starterTips) {
    await db.query(
      'INSERT INTO tips (title, category, content, created_by) VALUES ($1, $2, $3, $4)',
      [title, category, content, adminId]
    );
  }

  // created_at is set "minutes ago" so the feed looks realistic
  for (const [area, status, duration, notes, hoursAgo] of sampleReports) {
    await db.query(
      `INSERT INTO reports (user_id, area, status, estimated_duration, notes, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW() - ($6 || ' hours')::interval)`,
      [userId, area, status, duration, notes, hoursAgo]
    );
  }

  await db.query(
    `INSERT INTO advisories (title, message, area, severity, created_by) VALUES
     ('Unplug appliances during outages', 'Power surges are common when supply is restored. Unplug sensitive electronics during outages to avoid damage.', NULL, 'Warning', $1),
     ('Planned maintenance - Tema', 'Scheduled maintenance may cause outages in Tema Community 25 this week. Charge devices in advance.', 'Tema Community 25', 'Info', $1)`,
    [adminId]
  );

  console.log('Starter data added. Admin: admin@gridwatch.com / Admin@123');
}

module.exports = initDatabase;
