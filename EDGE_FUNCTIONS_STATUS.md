# 🔧 Edge Functions Status & Troubleshooting

## Current Status

### ⚠️ Main Functions - Boot Error (503)
- ⚠️ `orchestrator` - Deployed but not starting
- ⚠️ `asset-scanner` - Deployed but not starting
- **Issue**: Complex imports from `_shared` folder causing boot failures

### ✅ Test Functions Created
- ✅ Created `orchestrator-test` - Simplified version without complex imports
- ✅ Created `asset-scanner-test` - Simplified version without complex imports
- **Next**: Deploy these to verify deployment mechanism works

---

## What Was Fixed

### Issue 1: Missing Exports ✅
**Error**: `The requested module '../_shared/bot-state.ts' does not provide an export named 'getBotState'`

**Fix**: Added helper functions to `bot-state.ts`:
```typescript
export async function getBotState(supabase: SupabaseClient): Promise<BotConfig>
export async function updateBotState(supabase: SupabaseClient, state: BotState): Promise<BotConfig>
export async function updateBotMode(supabase: SupabaseClient, mode: BotMode): Promise<BotConfig>
```

### Issue 2: Missing logAgentDecision Export ✅
**Error**: `The requested module './logging.ts' does not provide an export named 'logAgentDecision'`

**Fix**: Added standalone helper function to `logging.ts`:
```typescript
export async function logAgentDecision(
  supabase: SupabaseClient,
  agentName: string,
  level: LogLevel,
  message: string,
  metadata?: Record<string, any>
): Promise<void>
```

### Issue 3: Property Name Mismatches ✅
**Error**: Using snake_case database column names instead of camelCase TypeScript properties

**Fix**: Updated all files to use correct TypeScript property names:
- `volume_24h` → `volume24h`
- `last_price` → `lastPrice`
- `metadata_json` → `metadataJson`
- `last_scan` → `lastScan`
- `config_json` → `configJson`

---

## Recommended Next Steps

### Option 1: Deploy Test Functions (Recommended)

Deploy the simplified test functions to verify the deployment mechanism works:

```bash
cd supabase

# Deploy test functions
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

If these work, the issue is confirmed to be with the complex `_shared` imports.

### Option 2: Check Logs in Dashboard

1. Go to: https://supabase.com/dashboard/project/gqyesznnrbjrkuiekayk/functions
2. Click on "orchestrator" or "asset-scanner"
3. Check the "Logs" tab for specific error messages
4. Share the error details

### Option 3: Continue with Dashboard Development

The database is fully operational. You can:
- Build and test the dashboard UI
- Use the database directly
- Come back to Edge Functions later

---

## Alternative: Simplified Functions

If the full functions are too complex, we can deploy simplified versions first:

### Minimal Orchestrator
```typescript
// supabase/functions/orchestrator-simple/index.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { action } = await req.json();
    
    return new Response(
      JSON.stringify({
        success: true,
        message: `Orchestrator received action: ${action}`,
        action,
        timestamp: new Date().toISOString(),
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
```

Deploy it:
```bash
cd supabase
npx supabase functions deploy orchestrator-simple
```

Test it:
```bash
curl -X POST https://gqyesznnrbjrkuiekayk.supabase.co/functions/v1/orchestrator-simple \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"action":"status"}'
```

---

## Current Deployment Commands

To redeploy after fixes:

```bash
cd supabase

# Deploy orchestrator
npx supabase functions deploy orchestrator --import-map functions/import_map.json

# Deploy asset-scanner
npx supabase functions deploy asset-scanner --import-map functions/import_map.json
```

---

## What's Working

✅ **Database**: Fully operational  
✅ **Dashboard**: Connected and working  
✅ **Tables**: All 6 tables created  
✅ **Real-time**: Subscriptions enabled  

---

## What Needs Attention

⚠️ **Edge Functions**: Deployed but not starting  
- Need to check logs for specific errors
- May need to fix additional import/export issues
- Alternative: Deploy simplified versions first

---

## Recommendation

**Option 1: Debug Full Functions**
1. Check logs in Supabase Dashboard
2. Find the specific error
3. Fix the issue
4. Redeploy

**Option 2: Start Simple**
1. Deploy minimal test functions
2. Verify they work
3. Gradually add complexity
4. Test each addition

**Option 3: Continue with Dashboard**
1. The database is fully functional
2. Build out the UI components
3. Test with manual database operations
4. Come back to Edge Functions later

---

## Support

The database backend is 100% operational. The Edge Functions are optional for now - you can:
- Build and test the dashboard
- Manually insert test data
- Develop UI components
- Come back to Edge Functions when ready

**See logs at**: https://supabase.com/dashboard/project/gqyesznnrbjrkuiekayk/functions
