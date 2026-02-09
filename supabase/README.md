# Supabase Database Setup

This directory contains the database schema and configuration for the Autonomous Trading Cluster.

## Prerequisites

- [Supabase CLI](https://supabase.com/docs/guides/cli) installed
- Docker Desktop running (for local development)

## Local Development Setup

### 1. Initialize Supabase

```bash
# Start Supabase local instance
supabase start
```

This will:
- Start PostgreSQL database
- Apply all migrations from `migrations/` directory
- Enable pgvector extension
- Configure Row Level Security policies
- Enable Realtime subscriptions

### 2. Access Local Services

After starting, you'll see output with URLs and keys:

```
API URL: http://localhost:54321
DB URL: postgresql://postgres:postgres@localhost:54322/postgres
Studio URL: http://localhost:54323
Anon key: eyJh...
Service role key: eyJh...
```

### 3. View Database in Studio

Open the Studio URL in your browser to:
- View tables and data
- Test queries
- Monitor Realtime subscriptions
- Manage RLS policies

## Database Schema

### Tables

1. **bot_config** - Bot state and configuration
   - Stores current state (running/stopped/paused)
   - Stores mode (testnet/mainnet)
   - Stores configuration JSON

2. **assets** - Scanned tradeable assets
   - Fetched from Binance Futures API
   - Filtered by 24h volume > $50M
   - Timestamped for historical tracking

3. **asset_metadata** - Additional asset information
   - GitHub repository URLs
   - CoinGecko IDs
   - Custom metadata JSON

4. **trades** - All executed trades
   - Entry/exit prices
   - PnL tracking
   - Conviction scores
   - Stop-loss and take-profit levels
   - **Realtime enabled** for dashboard updates

5. **agent_logs** - Agent decision logs
   - All agent decisions (APPROVE/VETO)
   - Log levels (INFO/WARNING/ERROR)
   - Metadata and stack traces
   - **Realtime enabled** for dashboard updates

6. **market_memory** - Historical pattern storage
   - 384-dimensional vector embeddings
   - Outcome summaries
   - PnL percentages
   - Indicator snapshots
   - Uses pgvector for similarity search

### Indexes

Performance-optimized indexes on:
- Volume queries (DESC for top assets)
- Timestamp queries (DESC for recent data)
- Symbol lookups
- Status filtering
- Vector similarity search (IVFFlat)

### Row Level Security (RLS)

- **Service role**: Full access (for Edge Functions)
- **Anon role**: Read-only access (for Dashboard)

### Realtime Subscriptions

Enabled on:
- `trades` table - for live PnL updates
- `agent_logs` table - for live consensus feed

## Migrations

### Creating New Migrations

```bash
# Create a new migration file
supabase migration new <migration_name>

# Example
supabase migration new add_new_column
```

### Applying Migrations

```bash
# Apply all pending migrations
supabase db push

# Reset database and reapply all migrations
supabase db reset
```

## Production Deployment

### 1. Link to Supabase Project

```bash
# Link to your Supabase project
supabase link --project-ref <project-ref>
```

### 2. Push Migrations

```bash
# Push migrations to production
supabase db push
```

### 3. Configure Secrets

```bash
# Store API keys in Supabase Vault
supabase secrets set BINANCE_API_KEY=<your-key>
supabase secrets set BINANCE_API_SECRET=<your-secret>
supabase secrets set BINANCE_TESTNET_API_KEY=<your-testnet-key>
supabase secrets set BINANCE_TESTNET_API_SECRET=<your-testnet-secret>
supabase secrets set GITHUB_TOKEN=<your-token>
supabase secrets set ARKHAM_API_KEY=<your-key>
```

## Testing the Schema

### Query Examples

```sql
-- Check bot state
SELECT * FROM bot_config ORDER BY created_at DESC LIMIT 1;

-- View recent trades
SELECT symbol, side, entry, pnl, conviction_score, opened_at
FROM trades
ORDER BY opened_at DESC
LIMIT 10;

-- View agent decisions
SELECT agent_name, level, message, created_at
FROM agent_logs
ORDER BY created_at DESC
LIMIT 20;

-- Find similar market patterns (vector search)
SELECT symbol, outcome_summary, pnl_percent,
       embedding_vector <=> '[0.1, 0.2, ...]'::vector AS similarity
FROM market_memory
ORDER BY similarity
LIMIT 5;

-- Get open positions
SELECT symbol, side, entry, quantity, leverage, stop_loss, opened_at
FROM trades
WHERE status = 'open'
ORDER BY opened_at DESC;
```

### Realtime Testing

```javascript
// Subscribe to trades in JavaScript
const { createClient } = require('@supabase/supabase-js')

const supabase = createClient(
  'http://localhost:54321',
  'your-anon-key'
)

const channel = supabase
  .channel('trades-channel')
  .on('postgres_changes', 
    { event: 'INSERT', schema: 'public', table: 'trades' },
    (payload) => console.log('New trade:', payload.new)
  )
  .subscribe()
```

## Troubleshooting

### pgvector Extension Not Found

If you see errors about the vector type:

```bash
# Reset and restart Supabase
supabase db reset
supabase start
```

### Migration Conflicts

If migrations fail:

```bash
# Check migration status
supabase migration list

# Repair migrations
supabase migration repair <version>
```

### Realtime Not Working

Check that tables are added to the publication:

```sql
-- Verify Realtime is enabled
SELECT * FROM pg_publication_tables 
WHERE pubname = 'supabase_realtime';
```

## Requirements Validation

This schema satisfies the following requirements:

- ✅ **11.1**: bot_config table with state and configuration
- ✅ **11.2**: agent_logs table with agent decisions
- ✅ **11.3**: market_memory table with vector embeddings
- ✅ **11.4**: pgvector extension enabled for similarity search
- ✅ **11.5**: Realtime subscriptions on trades and agent_logs

## Additional Resources

- [Supabase Documentation](https://supabase.com/docs)
- [pgvector Documentation](https://github.com/pgvector/pgvector)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
