# Edge Functions Quick Reference

## Orchestrator Endpoints

### Start Bot
```bash
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/start
```

### Stop Bot
```bash
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/stop
```

### Pause Bot
```bash
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/pause
```

### Get Status
```bash
curl https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/status
```

### Set Mode (Testnet/Mainnet)
```bash
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/set-mode \
  -H "Content-Type: application/json" \
  -d '{"mode": "testnet"}'
```

### Panic Close (Emergency)
```bash
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/panic-close
```

## Asset Scanner

### Trigger Manual Scan
```bash
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/asset-scanner
```

## Deployment Commands

### Deploy Functions
```bash
# Deploy all
supabase functions deploy

# Deploy specific function
supabase functions deploy orchestrator
supabase functions deploy asset-scanner
```

### View Logs
```bash
# Real-time logs
supabase functions logs orchestrator --tail
supabase functions logs asset-scanner --tail

# Last N lines
supabase functions logs orchestrator --limit 100
```

### Manage Secrets
```bash
# Set secret
supabase secrets set SECRET_NAME=value

# List secrets
supabase secrets list

# Delete secret
supabase secrets unset SECRET_NAME
```

## Required Secrets

```bash
# Binance Testnet
supabase secrets set BINANCE_TESTNET_API_KEY=xxx
supabase secrets set BINANCE_TESTNET_API_SECRET=xxx

# Binance Mainnet
supabase secrets set BINANCE_API_KEY=xxx
supabase secrets set BINANCE_API_SECRET=xxx

# External APIs
supabase secrets set GITHUB_TOKEN=xxx
supabase secrets set ARKHAM_API_KEY=xxx

# Configuration
supabase secrets set VOLUME_THRESHOLD=50000000
supabase secrets set SCAN_INTERVAL_MS=300000
supabase secrets set RISK_PERCENT_PER_TRADE=2.0
```

## Testing

```bash
# Run all tests
deno test --allow-net --allow-env --allow-import supabase/functions/_shared/

# Run specific test
deno test --allow-net --allow-env --allow-import supabase/functions/_shared/binance-client-mode.test.ts
```

## Database Queries

```sql
-- Check bot state
SELECT * FROM bot_config;

-- View recent logs
SELECT * FROM agent_logs ORDER BY created_at DESC LIMIT 50;

-- View scanned assets
SELECT * FROM assets ORDER BY scanned_at DESC LIMIT 20;

-- View open trades
SELECT * FROM trades WHERE status = 'open';

-- View recent closed trades
SELECT * FROM trades WHERE status = 'closed' ORDER BY closed_at DESC LIMIT 10;
```

## Common Workflows

### Initial Setup
```bash
# 1. Link project
supabase link --project-ref YOUR_REF

# 2. Run migrations
supabase db push

# 3. Set secrets
supabase secrets set BINANCE_TESTNET_API_KEY=xxx
# ... (set all required secrets)

# 4. Deploy functions
supabase functions deploy

# 5. Initialize bot config (via SQL)
# INSERT INTO bot_config (state, mode) VALUES ('stopped', 'testnet');
```

### Start Trading (Testnet)
```bash
# 1. Verify mode is testnet
curl https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/status

# 2. Start bot
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/start

# 3. Trigger scan
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/asset-scanner

# 4. Monitor logs
supabase functions logs orchestrator --tail
```

### Emergency Stop
```bash
# 1. Panic close all positions
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/panic-close

# 2. Stop bot
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/stop
```

### Switch to Mainnet (Use with Caution!)
```bash
# 1. Stop bot
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/stop

# 2. Switch mode
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/set-mode \
  -H "Content-Type: application/json" \
  -d '{"mode": "mainnet"}'

# 3. Verify mode
curl https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/status

# 4. Start bot (only if you're ready!)
curl -X POST https://YOUR_PROJECT.supabase.co/functions/v1/orchestrator/start
```

## Troubleshooting

### Check Function Status
```bash
supabase functions list
```

### View Recent Errors
```bash
supabase functions logs orchestrator --limit 50 | grep ERROR
```

### Test Database Connection
```bash
supabase db remote connect
```

### Verify Secrets
```bash
supabase secrets list
```

### Redeploy After Changes
```bash
# After code changes
supabase functions deploy orchestrator

# After secret changes
supabase secrets set SECRET_NAME=new_value
supabase functions deploy orchestrator
```

## Response Formats

### Status Response
```json
{
  "state": "running",
  "mode": "testnet",
  "lastScan": "2026-02-10T12:00:00Z",
  "openPositions": 3,
  "config": {
    "volumeThreshold": 50000000,
    "scanIntervalMs": 300000
  }
}
```

### Panic Close Response
```json
{
  "success": true,
  "message": "Closed 3 positions in 1234ms",
  "closedPositions": [
    {
      "tradeId": "uuid",
      "symbol": "BTCUSDT",
      "side": "LONG",
      "entry": 50000,
      "exit": 51000,
      "pnl": 100,
      "pnlPercent": 2.0
    }
  ],
  "duration": 1234
}
```

### Asset Scanner Response
```json
{
  "success": true,
  "message": "Scan completed: 15 assets found",
  "assetCount": 15,
  "duration": 2345,
  "assets": [
    {
      "symbol": "BTCUSDT",
      "volume24h": 75000000,
      "lastPrice": 50000
    }
  ]
}
```

## Support

- Documentation: `supabase/functions/README.md`
- Deployment Guide: `supabase/DEPLOYMENT_GUIDE.md`
- Vault Setup: `supabase/VAULT_SETUP.md`
- Design Document: `.kiro/specs/autonomous-trading-cluster/design.md`
