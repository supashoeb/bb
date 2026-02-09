# Deployment Guide for Autonomous Trading Cluster

This guide walks you through deploying the Autonomous Trading Cluster to Supabase.

## Prerequisites

1. **Supabase CLI** installed:
   ```bash
   npm install -g supabase
   ```

2. **Supabase Project** created at https://supabase.com

3. **API Keys** obtained:
   - Binance Testnet API keys
   - Binance Mainnet API keys (optional, for production)
   - GitHub Personal Access Token
   - Arkham API key

## Step 1: Initialize Supabase

If you haven't already initialized Supabase in this project:

```bash
# Login to Supabase
supabase login

# Link to your project
supabase link --project-ref your-project-ref
```

## Step 2: Run Database Migrations

Apply the database schema:

```bash
# Run all migrations
supabase db push

# Verify migrations
supabase db diff
```

This will create:
- `bot_config` table for bot state management
- `assets` table for scanned assets
- `asset_metadata` table for GitHub repo mappings
- `trades` table for trade records
- `agent_logs` table for agent decisions
- `market_memory` table with vector embeddings
- Indexes for performance
- Row Level Security policies
- Realtime subscriptions

## Step 3: Configure Secrets

Set up all required secrets in Supabase Vault:

```bash
# Binance Testnet (required for testing)
supabase secrets set BINANCE_TESTNET_API_KEY=your_testnet_api_key
supabase secrets set BINANCE_TESTNET_API_SECRET=your_testnet_api_secret

# Binance Mainnet (optional, use with caution!)
supabase secrets set BINANCE_API_KEY=your_mainnet_api_key
supabase secrets set BINANCE_API_SECRET=your_mainnet_api_secret

# GitHub API
supabase secrets set GITHUB_TOKEN=your_github_token

# Arkham API
supabase secrets set ARKHAM_API_KEY=your_arkham_api_key

# Optional configuration
supabase secrets set VOLUME_THRESHOLD=50000000
supabase secrets set SCAN_INTERVAL_MS=300000
supabase secrets set RISK_PERCENT_PER_TRADE=2.0
```

Verify secrets are set:
```bash
supabase secrets list
```

See [VAULT_SETUP.md](./VAULT_SETUP.md) for detailed instructions on obtaining API keys.

## Step 4: Deploy Edge Functions

Deploy both Edge Functions:

```bash
# Deploy orchestrator function
supabase functions deploy orchestrator

# Deploy asset scanner function
supabase functions deploy asset-scanner
```

Verify deployment:
```bash
supabase functions list
```

## Step 5: Initialize Bot Configuration

Create the initial bot configuration record:

```bash
# Connect to your database
supabase db remote connect

# Or use the SQL editor in Supabase Dashboard
```

Run this SQL:
```sql
INSERT INTO bot_config (state, mode, config_json)
VALUES (
  'stopped',
  'testnet',
  '{
    "volumeThreshold": 50000000,
    "scanIntervalMs": 300000,
    "riskPercentPerTrade": 2.0
  }'::jsonb
);
```

## Step 6: Test the Deployment

### Test the Orchestrator

Get bot status:
```bash
curl https://your-project-ref.supabase.co/functions/v1/orchestrator/status
```

Start the bot:
```bash
curl -X POST https://your-project-ref.supabase.co/functions/v1/orchestrator/start
```

Check status again:
```bash
curl https://your-project-ref.supabase.co/functions/v1/orchestrator/status
```

Stop the bot:
```bash
curl -X POST https://your-project-ref.supabase.co/functions/v1/orchestrator/stop
```

### Test the Asset Scanner

Trigger a manual scan:
```bash
curl -X POST https://your-project-ref.supabase.co/functions/v1/asset-scanner
```

Check the logs:
```bash
supabase functions logs asset-scanner --tail
```

### Test Mode Switching

Switch to mainnet mode (be careful!):
```bash
curl -X POST https://your-project-ref.supabase.co/functions/v1/orchestrator/set-mode \
  -H "Content-Type: application/json" \
  -d '{"mode": "mainnet"}'
```

Switch back to testnet:
```bash
curl -X POST https://your-project-ref.supabase.co/functions/v1/orchestrator/set-mode \
  -H "Content-Type: application/json" \
  -d '{"mode": "testnet"}'
```

## Step 7: Set Up Scheduled Scanning (Optional)

To run the asset scanner on a schedule, you can use:

### Option A: Supabase Cron Jobs (Recommended)

Create a database function and cron job:

```sql
-- Create function to call Edge Function
CREATE OR REPLACE FUNCTION trigger_asset_scan()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- This would need to be implemented with pg_net or similar
  -- For now, use external cron service
  RAISE NOTICE 'Asset scan triggered';
END;
$$;

-- Schedule it (requires pg_cron extension)
SELECT cron.schedule(
  'asset-scan-job',
  '*/5 * * * *', -- Every 5 minutes
  'SELECT trigger_asset_scan();'
);
```

### Option B: External Cron Service

Use a service like:
- GitHub Actions (free for public repos)
- Vercel Cron Jobs
- AWS EventBridge
- Google Cloud Scheduler

Example GitHub Action (`.github/workflows/scan-assets.yml`):
```yaml
name: Scan Assets
on:
  schedule:
    - cron: '*/5 * * * *' # Every 5 minutes
  workflow_dispatch: # Allow manual trigger

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger Asset Scan
        run: |
          curl -X POST ${{ secrets.SUPABASE_FUNCTION_URL }}/asset-scanner
```

## Step 8: Monitor the System

### View Logs

```bash
# Orchestrator logs
supabase functions logs orchestrator --tail

# Asset scanner logs
supabase functions logs asset-scanner --tail

# All logs
supabase functions logs --tail
```

### Query Database

Check agent logs:
```sql
SELECT * FROM agent_logs
ORDER BY created_at DESC
LIMIT 50;
```

Check scanned assets:
```sql
SELECT * FROM assets
ORDER BY scanned_at DESC
LIMIT 20;
```

Check bot state:
```sql
SELECT * FROM bot_config;
```

## Troubleshooting

### "Missing Binance API credentials" Error

**Problem**: Edge Function can't find API keys

**Solution**:
1. Verify secrets are set: `supabase secrets list`
2. Check secret names match exactly (case-sensitive)
3. Redeploy functions after setting secrets: `supabase functions deploy orchestrator`

### "Failed to fetch futures pairs" Error

**Problem**: Can't connect to Binance API

**Solution**:
1. Verify API keys are valid
2. Check if you're using the correct mode (testnet vs mainnet)
3. Verify network connectivity
4. Check Binance API status: https://www.binance.com/en/support/announcement

### "Database connection failed" Error

**Problem**: Can't connect to Supabase database

**Solution**:
1. Verify project is linked: `supabase link --project-ref your-ref`
2. Check database is running in Supabase Dashboard
3. Verify migrations are applied: `supabase db push`

### "Rate limit exceeded" Error

**Problem**: Too many API requests

**Solution**:
1. Increase scan interval: `supabase secrets set SCAN_INTERVAL_MS=600000`
2. Implement request caching
3. Check circuit breaker status in logs

### Edge Function Timeout

**Problem**: Function takes too long to execute

**Solution**:
1. Check external API response times
2. Optimize database queries
3. Reduce number of assets being processed
4. Increase function timeout (if possible)

## Production Checklist

Before going to production with mainnet:

- [ ] All tests passing
- [ ] Testnet thoroughly tested
- [ ] API keys secured in Vault
- [ ] IP whitelist configured on Binance
- [ ] Monitoring and alerting set up
- [ ] Backup strategy in place
- [ ] Risk limits configured appropriately
- [ ] Emergency stop procedures documented
- [ ] Team trained on panic-close button
- [ ] Legal and compliance requirements met

## Next Steps

After deployment:

1. **Deploy the Dashboard** (Task 15-23)
   - Set up Next.js project
   - Configure Supabase client
   - Implement real-time subscriptions
   - Deploy to Vercel

2. **Test End-to-End**
   - Start bot from dashboard
   - Monitor agent decisions
   - Verify trades execute correctly
   - Test panic-close functionality

3. **Monitor and Optimize**
   - Track performance metrics
   - Optimize slow queries
   - Tune agent parameters
   - Adjust risk limits

## Support

For issues or questions:
- Check logs: `supabase functions logs --tail`
- Review documentation in `supabase/README.md`
- Check Supabase status: https://status.supabase.com/
- Binance API docs: https://binance-docs.github.io/apidocs/futures/en/
