# Supabase Quick Start Guide

Get the Autonomous Trading Cluster database up and running in 5 minutes.

## Prerequisites

1. Install Supabase CLI:
   ```bash
   # macOS
   brew install supabase/tap/supabase
   
   # Windows
   scoop bucket add supabase https://github.com/supabase/scoop-bucket.git
   scoop install supabase
   
   # Linux
   brew install supabase/tap/supabase
   ```

2. Install Docker Desktop and ensure it's running

## Local Development (5 Steps)

### Step 1: Start Supabase

```bash
cd supabase
supabase start
```

This will:
- Download and start PostgreSQL, PostgREST, GoTrue, and other services
- Apply the migration file automatically
- Create all tables, indexes, and policies
- Enable pgvector extension
- Configure Realtime subscriptions

**Expected output:**
```
Started supabase local development setup.

         API URL: http://localhost:54321
          DB URL: postgresql://postgres:postgres@localhost:54322/postgres
      Studio URL: http://localhost:54323
    Inbucket URL: http://localhost:54324
        anon key: eyJhbGc...
service_role key: eyJhbGc...
```

### Step 2: Verify Schema

```bash
# Connect to the database
supabase db reset

# Or run validation script
psql postgresql://postgres:postgres@localhost:54322/postgres -f validate_schema.sql
```

### Step 3: Seed Test Data (Optional)

```bash
psql postgresql://postgres:postgres@localhost:54322/postgres -f seed.sql
```

This adds:
- 8 sample assets (BTC, ETH, SOL, etc.)
- 7 sample trades (5 closed, 2 open)
- 9 agent decision logs
- 5 market memory records

### Step 4: Open Supabase Studio

Open http://localhost:54323 in your browser to:
- View tables and data
- Test SQL queries
- Monitor Realtime subscriptions
- Manage RLS policies

### Step 5: Get Connection Details

Save these for your application:

```bash
# View connection details
supabase status
```

Copy the `anon key` and `service_role key` for your environment variables.

## Environment Variables

Create a `.env.local` file in your project root:

```env
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here

# For Edge Functions (use service_role key)
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here
```

## Testing the Database

### Test 1: Query Tables

```bash
psql postgresql://postgres:postgres@localhost:54322/postgres
```

```sql
-- Check bot state
SELECT * FROM bot_config;

-- View recent trades
SELECT symbol, side, entry, pnl, status FROM trades ORDER BY opened_at DESC;

-- View agent logs
SELECT agent_name, level, message FROM agent_logs ORDER BY created_at DESC LIMIT 10;
```

### Test 2: Test Realtime

Create a test file `test-realtime.js`:

```javascript
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'http://localhost:54321',
  'your-anon-key'
)

// Subscribe to trades
const channel = supabase
  .channel('test-channel')
  .on('postgres_changes', 
    { event: 'INSERT', schema: 'public', table: 'trades' },
    (payload) => console.log('New trade:', payload.new)
  )
  .subscribe()

console.log('Listening for new trades...')
```

Run it:
```bash
node test-realtime.js
```

Then insert a trade in another terminal to see the real-time update.

### Test 3: Test Vector Search

```sql
-- Insert a test memory
INSERT INTO market_memory (
  symbol, 
  embedding_vector, 
  outcome_summary, 
  pnl_percent, 
  indicators_json
) VALUES (
  'TESTUSDT',
  array_fill(0.5, ARRAY[384])::vector,
  'Test pattern',
  2.5,
  '{}'::jsonb
);

-- Find similar patterns
SELECT 
  symbol, 
  outcome_summary, 
  pnl_percent,
  embedding_vector <=> array_fill(0.5, ARRAY[384])::vector AS similarity
FROM market_memory
ORDER BY similarity
LIMIT 5;
```

## Production Deployment

### Step 1: Create Supabase Project

1. Go to https://supabase.com
2. Create a new project
3. Wait for provisioning (~2 minutes)

### Step 2: Link Local to Remote

```bash
# Get your project ref from the Supabase dashboard URL
# Example: https://app.supabase.com/project/abcdefghijklmnop
# Project ref: abcdefghijklmnop

supabase link --project-ref your-project-ref
```

### Step 3: Push Migrations

```bash
# Push the schema to production
supabase db push
```

### Step 4: Configure Secrets

```bash
# Store API keys in Supabase Vault
supabase secrets set BINANCE_API_KEY=your-key
supabase secrets set BINANCE_API_SECRET=your-secret
supabase secrets set BINANCE_TESTNET_API_KEY=your-testnet-key
supabase secrets set BINANCE_TESTNET_API_SECRET=your-testnet-secret
supabase secrets set GITHUB_TOKEN=your-token
supabase secrets set ARKHAM_API_KEY=your-key
```

### Step 5: Update Environment Variables

Update your production `.env`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-production-anon-key
```

## Common Commands

```bash
# Start Supabase
supabase start

# Stop Supabase
supabase stop

# Reset database (reapply all migrations)
supabase db reset

# View status
supabase status

# View logs
supabase logs

# Create new migration
supabase migration new migration_name

# Push migrations to remote
supabase db push

# Pull remote schema
supabase db pull
```

## Troubleshooting

### Issue: "Docker is not running"

**Solution:** Start Docker Desktop and wait for it to fully start, then run `supabase start` again.

### Issue: "Port already in use"

**Solution:** Stop other services using ports 54321-54326, or stop Supabase and start again:
```bash
supabase stop
supabase start
```

### Issue: "pgvector extension not found"

**Solution:** Reset the database:
```bash
supabase db reset
```

### Issue: "Migration failed"

**Solution:** Check the migration file for syntax errors:
```bash
# View migration status
supabase migration list

# Repair if needed
supabase migration repair <version>
```

### Issue: "Realtime not working"

**Solution:** Verify tables are in the publication:
```sql
SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime';
```

If missing, run:
```sql
ALTER PUBLICATION supabase_realtime ADD TABLE trades;
ALTER PUBLICATION supabase_realtime ADD TABLE agent_logs;
```

## Next Steps

1. ✅ Database is running
2. 📝 Implement Edge Functions (orchestrator, agents)
3. 🎨 Build Next.js Dashboard
4. 🔌 Connect Dashboard to Supabase
5. 🚀 Deploy to production

## Resources

- [Supabase Documentation](https://supabase.com/docs)
- [pgvector Guide](https://supabase.com/docs/guides/ai/vector-columns)
- [Realtime Guide](https://supabase.com/docs/guides/realtime)
- [Edge Functions Guide](https://supabase.com/docs/guides/functions)
