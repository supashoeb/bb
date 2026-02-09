# Deploy Database Schema to Supabase

## Issue
The dashboard shows: "Could not find the table 'public.bot_config' in the schema cache"

This means the database tables haven't been created yet.

## Solution
Run the database migrations to create all required tables.

## Option 1: Using Supabase SQL Editor (Recommended - No CLI needed)

### Step 1: Open Supabase SQL Editor
1. Go to https://supabase.com/dashboard
2. Select your project: `gqyesznnrbjrkuiekayk`
3. Click on **SQL Editor** in the left sidebar

### Step 2: Run the Initial Schema Migration
1. Click **New Query**
2. Copy the entire contents of `supabase/migrations/20260209000000_initial_schema.sql`
3. Paste it into the SQL Editor
4. Click **Run** (or press Ctrl+Enter)

### Step 3: Run the Similarity Search Migration
1. Click **New Query** again
2. Copy the entire contents of `supabase/migrations/20260210000000_add_similarity_search.sql`
3. Paste it into the SQL Editor
4. Click **Run**

### Step 4: Verify Tables Were Created
Run this query to check:
```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public'
ORDER BY table_name;
```

You should see:
- `agent_logs`
- `asset_metadata`
- `assets`
- `bot_config`
- `market_memory`
- `trades`

### Step 5: Verify Initial Data
Run this query:
```sql
SELECT * FROM bot_config;
```

You should see one row with:
- state: `stopped`
- mode: `testnet`
- config_json with default settings

### Step 6: Refresh Dashboard
1. Go back to http://localhost:3000
2. Refresh the page
3. The connection status should now show "Connected to Supabase"

## Option 2: Using Supabase CLI (If you want to install it)

### Install Supabase CLI
```bash
# Using npm
npm install -g supabase

# Or using Scoop (Windows)
scoop bucket add supabase https://github.com/supabase/scoop-bucket.git
scoop install supabase
```

### Link to Your Project
```bash
cd supabase
supabase link --project-ref gqyesznnrbjrkuiekayk
```

### Push Migrations
```bash
supabase db push
```

This will automatically run all migrations in the `supabase/migrations/` folder.

## Option 3: Manual SQL Execution

If you prefer, you can also execute the SQL directly:

### 1. Connect to Database
Use the connection string:
```
postgresql://postgres:Shoeb8999941541@db.gqyesznnrbjrkuiekayk.supabase.co:5432/postgres
```

### 2. Run Migrations
Execute the SQL files in order:
1. `20260209000000_initial_schema.sql`
2. `20260210000000_add_similarity_search.sql`

## Verification Checklist

After running the migrations, verify:

- [ ] Tables created (6 tables total)
- [ ] Indexes created
- [ ] RLS policies enabled
- [ ] Realtime enabled on trades and agent_logs
- [ ] Initial bot_config row inserted
- [ ] Dashboard connection status shows "Connected"

## Expected Dashboard Behavior After Migration

Once migrations are complete, the dashboard should show:

**Connection Status Card:**
- 🟢 Connected to Supabase
- Bot State: `stopped`
- Trading Mode: `testnet`
- Last Updated: (timestamp)

## Troubleshooting

### Error: "extension vector does not exist"
The pgvector extension needs to be enabled. Run:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

### Error: "permission denied"
Make sure you're using the database password, not the anon key.
Use the SQL Editor in Supabase Dashboard (it has full permissions).

### Error: "relation already exists"
The tables are already created. You can skip the migration or drop and recreate:
```sql
DROP TABLE IF EXISTS bot_config CASCADE;
DROP TABLE IF EXISTS assets CASCADE;
DROP TABLE IF EXISTS asset_metadata CASCADE;
DROP TABLE IF EXISTS trades CASCADE;
DROP TABLE IF EXISTS agent_logs CASCADE;
DROP TABLE IF EXISTS market_memory CASCADE;
```
Then run the migration again.

## Quick Copy-Paste for SQL Editor

### Migration 1: Initial Schema
Open `supabase/migrations/20260209000000_initial_schema.sql` and copy all contents.

### Migration 2: Similarity Search
Open `supabase/migrations/20260210000000_add_similarity_search.sql` and copy all contents.

## After Successful Migration

1. ✅ Dashboard will connect successfully
2. ✅ Real-time subscriptions will work
3. ✅ Bot controls will be functional
4. ✅ Ready to implement remaining dashboard components

## Need Help?

If you encounter issues:
1. Check Supabase project logs
2. Verify you're in the correct project
3. Ensure you have admin access
4. Try using the SQL Editor (easiest method)

---

**Recommended Method**: Use Supabase SQL Editor (Option 1)  
**Estimated Time**: 2-3 minutes  
**Difficulty**: Easy (just copy and paste)
