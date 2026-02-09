# 🚀 Redeploy Edge Functions

## Fixed Issues

✅ **Missing `logAgentDecision` export** - Added to `logging.ts`
✅ **Property name mismatches** - Fixed camelCase vs snake_case issues
✅ **Orchestrator initialization** - Removed incorrect instantiation

## Deployment Commands

Run these commands to redeploy the fixed Edge Functions:

```bash
cd supabase

# Deploy orchestrator function
npx supabase functions deploy orchestrator

# Deploy asset-scanner function
npx supabase functions deploy asset-scanner
```

## Test the Functions

After deployment, test them with these commands:

### Test Orchestrator Status
```bash
curl https://gqyesznnrbjrkuiekayk.supabase.co/functions/v1/orchestrator/status \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxeWVzem5ucmJqcmt1aWVrYXlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA2NDg4MTcsImV4cCI6MjA4NjIyNDgxN30.-Y7aS6JTDJPDiMG7Qaihz9RILR_cmkD5YlT3KpZUeKc"
```

Expected response:
```json
{
  "state": "stopped",
  "mode": "testnet",
  "lastScan": null,
  "openPositions": 0,
  "config": null
}
```

### Test Asset Scanner
```bash
curl https://gqyesznnrbjrkuiekayk.supabase.co/functions/v1/asset-scanner \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxeWVzem5ucmJqcmt1aWVrYXlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA2NDg4MTcsImV4cCI6MjA4NjIyNDgxN30.-Y7aS6JTDJPDiMG7Qaihz9RILR_cmkD5YlT3KpZUeKc"
```

Expected response (when bot is stopped):
```json
{
  "success": true,
  "message": "Scan skipped - bot is stopped",
  "state": "stopped"
}
```

## Alternative: Deploy Test Functions First

If you want to verify the deployment mechanism works before deploying the full functions:

```bash
cd supabase

# Deploy simplified test functions
npx supabase functions deploy orchestrator-test
npx supabase functions deploy asset-scanner-test
```

Test them:
```bash
# Test orchestrator-test
curl https://gqyesznnrbjrkuiekayk.supabase.co/functions/v1/orchestrator-test \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxeWVzem5ucmJqcmt1aWVrYXlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA2NDg4MTcsImV4cCI6MjA4NjIyNDgxN30.-Y7aS6JTDJPDiMG7Qaihz9RILR_cmkD5YlT3KpZUeKc"

# Test asset-scanner-test
curl https://gqyesznnrbjrkuiekayk.supabase.co/functions/v1/asset-scanner-test \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxeWVzem5ucmJqcmt1aWVrYXlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA2NDg4MTcsImV4cCI6MjA4NjIyNDgxN30.-Y7aS6JTDJPDiMG7Qaihz9RILR_cmkD5YlT3KpZUeKc"
```

## Verify Deployment

After deployment, run the backend check script:

```bash
node check-backend.js
```

You should see:
- ✅ Database: Connected
- ✅ Tables: All 6 tables created
- ✅ Orchestrator: Working (200 response)
- ✅ Asset Scanner: Working (200 response)

## What's Next

Once the Edge Functions are working:

1. **Test Bot Controls** - Use the dashboard to start/stop/pause the bot
2. **Test Asset Scanning** - Start the bot and verify assets are scanned
3. **Monitor Logs** - Check the `agent_logs` table for activity
4. **Set Up Vault Secrets** - Add Binance API keys for live trading

## Troubleshooting

If functions still fail:

1. **Check Logs**: https://supabase.com/dashboard/project/gqyesznnrbjrkuiekayk/functions
2. **Verify Imports**: Ensure all `_shared` imports use `.ts` extension
3. **Check Environment**: Verify `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set
4. **Test Locally**: Run `supabase start` and test functions locally first

## Files Modified

- ✅ `supabase/functions/_shared/logging.ts` - Added `logAgentDecision` export
- ✅ `supabase/functions/orchestrator/index.ts` - Fixed property names
- ✅ `supabase/functions/asset-scanner/index.ts` - Fixed property names
- ✅ `supabase/functions/_shared/panic-close.ts` - Fixed property names
- ✅ `supabase/functions/orchestrator-test/index.ts` - Created test function
- ✅ `supabase/functions/asset-scanner-test/index.ts` - Created test function
