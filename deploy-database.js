/**
 * Deploy Database Migrations to Supabase
 * This script connects directly to the PostgreSQL database and runs migrations
 */

const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const connectionString = 'postgresql://postgres:Shoeb8999941541@db.gqyesznnrbjrkuiekayk.supabase.co:5432/postgres';

async function deployMigrations() {
  const client = new Client({ connectionString });
  
  try {
    console.log('🔌 Connecting to Supabase database...');
    await client.connect();
    console.log('✅ Connected successfully!\n');
    
    // Migration 1: Initial Schema
    console.log('📦 Running Migration 1: Initial Schema...');
    const migration1Path = path.join(__dirname, 'supabase', 'migrations', '20260209000000_initial_schema.sql');
    const migration1SQL = fs.readFileSync(migration1Path, 'utf8');
    
    await client.query(migration1SQL);
    console.log('✅ Migration 1 complete!\n');
    
    // Migration 2: Similarity Search
    console.log('📦 Running Migration 2: Similarity Search Function...');
    const migration2Path = path.join(__dirname, 'supabase', 'migrations', '20260210000000_add_similarity_search.sql');
    const migration2SQL = fs.readFileSync(migration2Path, 'utf8');
    
    await client.query(migration2SQL);
    console.log('✅ Migration 2 complete!\n');
    
    // Verify tables were created
    console.log('🔍 Verifying tables...');
    const result = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);
    
    console.log('✅ Tables created:');
    result.rows.forEach(row => {
      console.log(`   - ${row.table_name}`);
    });
    
    // Check bot_config
    console.log('\n🔍 Checking initial bot configuration...');
    const configResult = await client.query('SELECT * FROM bot_config LIMIT 1');
    if (configResult.rows.length > 0) {
      console.log('✅ Bot config initialized:');
      console.log(`   State: ${configResult.rows[0].state}`);
      console.log(`   Mode: ${configResult.rows[0].mode}`);
    }
    
    console.log('\n🎉 Database deployment complete!');
    console.log('\n📝 Next steps:');
    console.log('   1. Refresh your dashboard at http://localhost:3000');
    console.log('   2. You should see "Connected to Supabase" ✅');
    console.log('   3. Continue with Task 16: Dashboard layout and navigation');
    
  } catch (error) {
    console.error('\n❌ Error deploying migrations:');
    console.error(error.message);
    console.error('\nTroubleshooting:');
    console.error('  - Check that the database password is correct');
    console.error('  - Verify the connection string is accessible');
    console.error('  - Try using the Supabase SQL Editor instead (see QUICK_DATABASE_SETUP.md)');
    process.exit(1);
  } finally {
    await client.end();
  }
}

// Run the deployment
deployMigrations();
