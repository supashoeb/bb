# 🔍 How to Check Backend Status

## Backend Components

Your backend has 2 main components:

### 1. Database (Supabase PostgreSQL) ✅
**Status**: Running  
**Location**: Supabase Cloud  

### 2. Edge Functions (Deno Runtime) ⏳
**Status**: Not deployed yet  
**Location**: Need to deploy to Supabase  

---

## Check Database Status

### Method 1: Supabase Dashboard
1. Go to: https://supabase.com/dashboard/project/gqyesznnrbjrkuiekayk/editor
2. Check left sidebar - you should see 6 tables:
   - ✅ agent_logs
   - ✅ asset_metadata
   - ✅ assets
   - ✅ bot_config
   - ✅ market_memory
   - ✅ trades

### Method 2: Your Dashboard
1. Open: http://localhost:3000
2. Look for "Supabase Connection" card
3. Should show: 🟢 "Connected to Supabase"

### Method 3: SQL Query
1. Go to: https://supabase.com/dashboard/project/gqyesznnrbjrkuiekayk/sql/new
2. Run this query:
```sql
SELECT 
  table_name,
  (SELECT COUNT(*) FROM information_schema.columns 
   WHERE table_name = t.table_name) as column_count
FROM information_schema.tables t
WHERE table_schema = 'public'
ORDER BY table_name;
```
3. Should return 6 tables

---

## Check Edge Functions Status

### Method 1: Supabase Dashboard
1. Go to: https://supabase.com/dashboard/project/gqyesznnrbjrkuiekayk/functions
2. Check if functions are listed:
   - orchestrator
   - asset-scanner

**If you see them**: ✅ Deployed  
**If list is empty**: ❌ Not deployed yet

### Method 2: Try to Call a Function
Run this in your terminal:
```bash
curl -i --location --request POST \
  'https://gqyesznnrbjrkuiekayk.supabase.co/functions/v1/orchestrator' \
  --header 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxeWVzem5ucmJqcmt1aWVrYXlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA2NDg4MTcsImV4cCI6MjA4NjIyNDgxN30.-Y7aS6JTDJPDiMG7Qaihz9RILR_cmkD5YlT3KpZUeKc' \
  --header 'Content-Type: application/json' \
  --data '{"action":"status"}'
```

**If deployed**: Returns JSON response  
**If not deployed**: Returns 404 error

---

## Deploy Edge Functions

Your Edge Functions are coded but not deployed yet. Here's how to deploy them:

### Prerequisites
You need to authenticate with Supabase first.

### Step 1: Login to Supabase CLI
```bash
npx supabase login
```

This will open a browser window for authentication.

### Step 2: Link Your Project
```bash
cd supabase
npx supabase link --project-ref gqyesznnrbjrkuiekayk
```

### Step 3: Deploy Functions
```bash
npx supabase functions deploy orchestrator
npx supabase functions deploy asset-scanner
```

### Step 4: Verify Deployment
```bash
npx supabase functions list
```

Should show:
```
orchestrator
asset-scanner
```

---

## Quick Status Check Script

Create a file `check-backend.js`:

```javascript
const SUPABASE_URL = 'https://gqyesznnrbjrkuiekayk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxeWVzem5ucmJqcmt1aWVrYXlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA2NDg4MTcsImV4cCI6MjA4NjIyNDgxN30.-Y7aS6JTDJPDiMG7Qaihz9RILR_cmkD5YlT3KpZUeKc';

async function checkBackend() {
  console.log('🔍 Checking Backend Status...\n');
  
  // Check Database
  console.log('1. Database Connection:');
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/bot_config?select=*&limit=1`, {
      headers: {
        'apikey': ANON_KEY,
        'Authorization': `Bearer ${ANON_KEY}`
      }
    });
    
    if (response.ok) {
      const data = await response.json();
      console.log('   ✅ Database: Connected');
      console.log(`   ✅ Bot Config: ${data.length > 0 ? 'Found' : 'Empty'}`);
    } else {
      console.log('   ❌ Database: Connection failed');
    }
  } catch (error) {
    console.log('   ❌ Database: Error -', error.message);
  }
  
  // Check Orchestrator Function
  console.log('\n2. Orchestrator Function:');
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
      console.log('   ❌ Not deployed yet');
    } else if (response.ok) {
      console.log('   ✅ Deployed and responding');
    } else {
      console.log(`   ⚠️  Deployed but returned ${response.status}`);
    }
  } catch (error) {
    console.log('   ❌ Error:', error.message);
  }
  
  // Check Asset Scanner Function
  console.log('\n3. Asset Scanner Function:');
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/asset-scanner`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ANON_KEY}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (response.status === 404) {
      console.log('   ❌ Not deployed yet');
    } else if (response.ok) {
      console.log('   ✅ Deployed and responding');
    } else {
      console.log(`   ⚠️  Deployed but returned ${response.status}`);
    }
  } catch (error) {
    console.log('   ❌ Error:', error.message);
  }
  
  console.log('\n📊 Summary:');
  console.log('   Database: ✅ Running on Supabase');
  console.log('   Edge Functions: Check results above');
  console.log('\nTo deploy Edge Functions:');
  console.log('   1. npx supabase login');
  console.log('   2. cd supabase');
  console.log('   3. npx supabase functions deploy orchestrator');
  console.log('   4. npx supabase functions deploy asset-scanner');
}

checkBackend();
```

Run it:
```bash
node check-backend.js
```

---

## Current Status Summary

### ✅ What's Running
- **Database**: Deployed and connected
- **Tables**: 6 tables created
- **RLS Policies**: Configured
- **Real-time**: Enabled
- **Dashboard**: Running at http://localhost:3000

### ⏳ What's Not Running Yet
- **Edge Functions**: Not deployed
  - orchestrator
  - asset-scanner

### 🎯 Next Steps

To get the full backend running:

1. **Deploy Edge Functions** (see steps above)
2. **Configure Vault Secrets** (API keys for Binance, GitHub, Arkham)
3. **Test the orchestrator** by calling it from the dashboard

---

## Troubleshooting

### "Function not found" error
- Edge Functions haven't been deployed yet
- Deploy them using `npx supabase functions deploy`

### "Authentication required" error
- Run `npx supabase login` first
- Make sure you're logged into the correct account

### "Project not linked" error
- Run `npx supabase link --project-ref gqyesznnrbjrkuiekayk`

---

## Quick Reference

| Component | Status | Check Method |
|-----------|--------|--------------|
| Database | ✅ Running | Dashboard shows "Connected" |
| Tables | ✅ Created | Supabase Table Editor |
| Edge Functions | ❌ Not deployed | Supabase Functions page |
| Dashboard | ✅ Running | http://localhost:3000 |

---

**Current Backend Status**: Database ✅ | Edge Functions ⏳  
**To Complete**: Deploy Edge Functions to Supabase
