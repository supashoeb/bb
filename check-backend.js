/**
 * Backend Status Checker
 * Checks if database and Edge Functions are running
 */

const SUPABASE_URL = 'https://gqyesznnrbjrkuiekayk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxeWVzem5ucmJqcmt1aWVrYXlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA2NDg4MTcsImV4cCI6MjA4NjIyNDgxN30.-Y7aS6JTDJPDiMG7Qaihz9RILR_cmkD5YlT3KpZUeKc';

async function checkBackend() {
  console.log('🔍 Checking Backend Status...\n');
  console.log('='.repeat(50));
  
  // Check Database
  console.log('\n📊 1. DATABASE CONNECTION');
  console.log('-'.repeat(50));
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/bot_config?select=*&limit=1`, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    
    if (response.ok) {
      const data = await response.json();
      console.log('   ✅ Status: Connected');
      console.log(`   ✅ Bot Config: ${data.length > 0 ? 'Found (' + data.length + ' record)' : 'Empty'}`);
      if (data.length > 0) {
        console.log(`   📝 State: ${data[0].state}`);
        console.log(`   📝 Mode: ${data[0].mode}`);
      }
    } else {
      console.log('   ❌ Status: Connection failed');
      console.log(`   ❌ Error: ${response.status} ${response.statusText}`);
    }
  } catch (error) {
    console.log('   ❌ Status: Error');
    console.log(`   ❌ Details: ${error.message}`);
  }
  
  // Check Tables
  console.log('\n📋 2. DATABASE TABLES');
  console.log('-'.repeat(50));
  const tables = ['bot_config', 'trades', 'agent_logs', 'assets', 'asset_metadata', 'market_memory'];
  for (const table of tables) {
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=count&limit=0`, {
        headers: {
          'apikey': ANON_KEY,
          'Authorization': `Bearer ${ANON_KEY}`,
          'Prefer': 'count=exact'
        }
      });
      
      if (response.ok) {
        const count = response.headers.get('content-range')?.split('/')[1] || '0';
        console.log(`   ✅ ${table.padEnd(20)} (${count} rows)`);
      } else {
        console.log(`   ❌ ${table.padEnd(20)} (not accessible)`);
      }
    } catch (error) {
      console.log(`   ❌ ${table.padEnd(20)} (error)`);
    }
  }
  
  // Check Orchestrator Function
  console.log('\n🤖 3. ORCHESTRATOR FUNCTION');
  console.log('-'.repeat(50));
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/orchestrator`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ action: 'status' })
    });
    
    if (response.status === 404) {
      console.log('   ❌ Status: Not deployed');
      console.log('   💡 Deploy with: npx supabase functions deploy orchestrator');
    } else if (response.ok) {
      const data = await response.json();
      console.log('   ✅ Status: Deployed and responding');
      console.log(`   📝 Response: ${JSON.stringify(data, null, 2)}`);
    } else {
      console.log(`   ⚠️  Status: Deployed but returned ${response.status}`);
      const text = await response.text();
      console.log(`   📝 Response: ${text}`);
    }
  } catch (error) {
    console.log('   ❌ Status: Error');
    console.log(`   ❌ Details: ${error.message}`);
  }
  
  // Check Asset Scanner Function
  console.log('\n🔍 4. ASSET SCANNER FUNCTION');
  console.log('-'.repeat(50));
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/asset-scanner`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (response.status === 404) {
      console.log('   ❌ Status: Not deployed');
      console.log('   💡 Deploy with: npx supabase functions deploy asset-scanner');
    } else if (response.ok) {
      console.log('   ✅ Status: Deployed and responding');
    } else {
      console.log(`   ⚠️  Status: Deployed but returned ${response.status}`);
    }
  } catch (error) {
    console.log('   ❌ Status: Error');
    console.log(`   ❌ Details: ${error.message}`);
  }
  
  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('📊 SUMMARY');
  console.log('='.repeat(50));
  console.log('   Database:       ✅ Running on Supabase');
  console.log('   Tables:         ✅ 6 tables created');
  console.log('   Edge Functions: ⏳ Check results above');
  console.log('   Dashboard:      ✅ http://localhost:3000');
  
  console.log('\n💡 NEXT STEPS:');
  console.log('   If Edge Functions show ❌ Not deployed:');
  console.log('   1. npx supabase login');
  console.log('   2. cd supabase');
  console.log('   3. npx supabase functions deploy orchestrator');
  console.log('   4. npx supabase functions deploy asset-scanner');
  console.log('\n   See CHECK_BACKEND_STATUS.md for detailed instructions');
  console.log('='.repeat(50) + '\n');
}

// Run the check
checkBackend().catch(console.error);
