# 🚀 Quick Database Setup (2 Minutes)

## Problem
Dashboard shows: **"Could not find the table 'public.bot_config'"**

## Solution
Run 2 SQL scripts in Supabase SQL Editor.

---

## Step-by-Step Instructions

### 1. Open Supabase SQL Editor
1. Go to: https://supabase.com/dashboard/project/gqyesznnrbjrkuiekayk
2. Click **SQL Editor** in the left sidebar
3. Click **New Query**

### 2. Run Migration 1 (Create Tables)

**Copy this file path**: `supabase/migrations/20260209000000_initial_schema.sql`

1. Open the file in your editor
2. Select ALL content (Ctrl+A)
3. Copy (Ctrl+C)
4. Paste into Supabase SQL Editor
5. Click **Run** button (or Ctrl+Enter)

**Wait for**: ✅ Success message

### 3. Run Migration 2 (Add Search Function)

**Copy this file path**: `supabase/migrations/20260210000000_add_similarity_search.sql`

1. Click **New Query** in SQL Editor
2. Open the file in your editor
3. Select ALL content (Ctrl+A)
4. Copy (Ctrl+C)
5. Paste into Supabase SQL Editor
6. Click **Run** button

**Wait for**: ✅ Success message

### 4. Verify Setup

Run this query in SQL Editor:
```sql
SELECT * FROM bot_config;
```

**Expected result**: One row showing:
- state: `stopped`
- mode: `testnet`
- config_json: `{...}`

### 5. Refresh Dashboard

1. Go to: http://localhost:3000
2. Press F5 to refresh
3. Look for **"Connected to Supabase"** ✅

---

## What Gets Created

### Tables (6 total)
- ✅ `bot_config` - Bot state and settings
- ✅ `trades` - All executed trades
- ✅ `agent_logs` - Agent decisions
- ✅ `assets` - Scanned trading pairs
- ✅ `asset_metadata` - Asset information
- ✅ `market_memory` - Historical patterns

### Features
- ✅ Row Level Security (RLS) policies
- ✅ Real-time subscriptions enabled
- ✅ Vector similarity search
- ✅ Indexes for performance
- ✅ Initial bot configuration

---

## Troubleshooting

### "Extension vector does not exist"
**Solution**: The SQL script will create it automatically. If it fails, run:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

### "Permission denied"
**Solution**: Make sure you're logged into Supabase Dashboard and using the SQL Editor (not a direct database connection).

### "Relation already exists"
**Solution**: Tables are already created! Skip to step 4 to verify.

### Still showing connection error?
1. Check you're in the correct Supabase project
2. Verify the SQL ran successfully (no red error messages)
3. Hard refresh the dashboard (Ctrl+Shift+R)
4. Check browser console for errors (F12)

---

## After Setup Complete

Your dashboard will show:
- 🟢 **Connected to Supabase**
- Bot State: **stopped**
- Trading Mode: **testnet**

You're now ready to implement the remaining dashboard components!

---

## Need the SQL Files?

**Migration 1**: `supabase/migrations/20260209000000_initial_schema.sql` (creates tables)  
**Migration 2**: `supabase/migrations/20260210000000_add_similarity_search.sql` (adds search function)

Both files are in your project. Just copy and paste into Supabase SQL Editor.

---

**Time Required**: 2-3 minutes  
**Difficulty**: Easy (just copy & paste)  
**Tools Needed**: Web browser only
