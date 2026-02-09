# Supabase Edge Functions

This directory contains the Supabase Edge Functions for the Autonomous Trading Cluster.

## Overview

The system uses two main Edge Functions:

1. **orchestrator** - Bot control and management
2. **asset-scanner** - Automated asset discovery and filtering

All shared code and utilities are in the `_shared/` directory.

## Edge Functions

### Orchestrator (`/orchestrator`)

The orchestrator function provides HTTP endpoints for controlling the trading bot.

**Endpoints:**

- `POST /orchestrator/start` - Start the trading bot
- `POST /orchestrator/stop` - Stop the trading bot
- `POST /orchestrator/pause` - Pause the trading bot
- `POST /orchestrator/panic-close` - Close all positions immediately
- `POST /orchestrator/set-mode` - Switch between testnet and mainnet
- `GET /orchestrator/status` - Get current bot status

**Example Usage:**

```bash
# Get status
curl https://your-project.supabase.co/functions/v1/orchestrator/status

# Start bot
curl -X POST https://your-project.supabase.co/functions/v1/orchestrator/start

# Set mode
curl -X POST https://your-project.supabase.co/functions/v1/orchestrator/set-mode \
  -H "Content-Type: application/json" \
  -d '{"mode": "testnet"}'

# Panic close
curl -X POST https://your-project.supabase.co/functions/v1/orchestrator/panic-close
```

### Asset Scanner (`/asset-scanner`)

The asset scanner function discovers tradeable assets from Binance and filters them by volume.

**Endpoints:**

- `POST /asset-scanner` - Trigger a manual asset scan

**Example Usage:**

```bash
# Trigger scan
curl -X POST https://your-project.supabase.co/functions/v1/asset-scanner
```

**Behavior:**

- Only runs when bot state is "running"
- Fetches all USDT futures pairs from Binance
- Filters by 24-hour volume threshold (default: $50M)
- Persists filtered assets to database
- Updates `last_scan` timestamp in bot_config

## Shared Modules (`/_shared`)

The `_shared/` directory contains reusable modules used by both Edge Functions:

### Core Components

- **orchestrator.ts** - Main orchestration logic
- **asset-scanner.ts** - Asset discovery and filtering
- **bot-state.ts** - Bot state management
- **panic-close.ts** - Emergency position closing

### Agents

- **base-agent.ts** - Abstract base class for all agents
- **researcher-agent.ts** - Fundamental analysis agent
- **analyst-agent.ts** - Technical analysis agent
- **risk-manager-agent.ts** - Risk management agent
- **agent-registry.ts** - Agent registration and lookup

### API Clients

- **binance-client.ts** - Binance Futures API wrapper
- **github-client.ts** - GitHub API wrapper
- **arkham-client.ts** - Arkham Intelligence API wrapper

### Utilities

- **error-handling.ts** - Retry logic and circuit breakers
- **logging.ts** - Structured logging
- **market-memory.ts** - Vector-based pattern matching
- **technical-indicators.ts** - Technical indicator calculations
- **scanning-loop.ts** - Scheduled scanning logic
- **types.ts** - TypeScript type definitions

## Deployment

### Prerequisites

1. Supabase CLI installed
2. Project linked to Supabase
3. Database migrations applied
4. Secrets configured in Vault

### Deploy Commands

```bash
# Deploy orchestrator
supabase functions deploy orchestrator

# Deploy asset scanner
supabase functions deploy asset-scanner

# Deploy all functions
supabase functions deploy
```

### Verify Deployment

```bash
# List deployed functions
supabase functions list

# View logs
supabase functions logs orchestrator --tail
supabase functions logs asset-scanner --tail
```

## Configuration

### Environment Variables (Supabase Vault)

Required secrets:
- `BINANCE_TESTNET_API_KEY`
- `BINANCE_TESTNET_API_SECRET`
- `BINANCE_API_KEY` (for mainnet)
- `BINANCE_API_SECRET` (for mainnet)
- `GITHUB_TOKEN`
- `ARKHAM_API_KEY`

Optional configuration:
- `VOLUME_THRESHOLD` (default: 50000000)
- `SCAN_INTERVAL_MS` (default: 300000)
- `RISK_PERCENT_PER_TRADE` (default: 2.0)

See [VAULT_SETUP.md](../VAULT_SETUP.md) for detailed setup instructions.

## Testing

### Run All Tests

```bash
# Run all tests
deno test --allow-net --allow-env --allow-import supabase/functions/_shared/

# Run specific test file
deno test --allow-net --allow-env --allow-import supabase/functions/_shared/binance-client-mode.test.ts
```

### Test Coverage

- Unit tests for individual components
- Property-based tests for correctness properties
- Integration tests for end-to-end flows

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Dashboard                             │
│                     (Next.js on Vercel)                      │
└────────────────────┬────────────────────────────────────────┘
                     │ HTTP/WebSocket
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                   Edge Functions                             │
│  ┌──────────────┐              ┌──────────────┐            │
│  │ Orchestrator │              │ Asset Scanner│            │
│  └──────┬───────┘              └──────┬───────┘            │
│         │                              │                     │
│         └──────────────┬───────────────┘                     │
│                        │                                     │
│              ┌─────────▼─────────┐                          │
│              │  Shared Modules   │                          │
│              │  - Agents         │                          │
│              │  - API Clients    │                          │
│              │  - Utilities      │                          │
│              └─────────┬─────────┘                          │
└────────────────────────┼─────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                  Supabase Database                           │
│  - bot_config    - trades         - market_memory           │
│  - assets        - agent_logs                               │
└─────────────────────────────────────────────────────────────┘
```

## Development

### Local Development

```bash
# Start Supabase locally
supabase start

# Serve functions locally
supabase functions serve orchestrator
supabase functions serve asset-scanner
```

### Hot Reload

Functions automatically reload when you save changes to the code.

### Debugging

```bash
# View real-time logs
supabase functions logs orchestrator --tail

# View specific number of log lines
supabase functions logs orchestrator --limit 100
```

## Security

### API Key Management

- All API keys stored in Supabase Vault (encrypted at rest)
- Keys never exposed to frontend
- Separate keys for testnet and mainnet
- Use environment variables in code: `Deno.env.get("KEY_NAME")`

### Database Access

- Edge Functions use service role (full access)
- Row Level Security (RLS) enabled on all tables
- Dashboard uses anon key (read-only access)

### Network Security

- CORS configured for allowed origins
- HTTPS for all communication
- Rate limiting on external APIs

## Monitoring

### Metrics to Track

- Function execution time
- Error rates
- API call latency
- Database query performance
- Circuit breaker state

### Logging

All functions use structured logging:

```typescript
await logAgentDecision(
  supabase,
  "component-name",
  "INFO",
  "Message",
  { metadata: "value" }
);
```

Log levels:
- `INFO` - Normal operations
- `WARNING` - Recoverable issues
- `ERROR` - Failures requiring attention

### Alerts

Set up alerts for:
- High error rates
- Function timeouts
- API authentication failures
- Database connection issues

## Troubleshooting

### Common Issues

**"Missing Binance API credentials"**
- Verify secrets are set: `supabase secrets list`
- Redeploy functions after setting secrets

**"Failed to fetch futures pairs"**
- Check API keys are valid
- Verify correct mode (testnet vs mainnet)
- Check Binance API status

**"Database connection failed"**
- Verify project is linked
- Check migrations are applied
- Verify database is running

**Function Timeout**
- Check external API response times
- Optimize database queries
- Reduce processing load

### Debug Mode

Enable verbose logging:

```typescript
// In your function code
console.log("Debug info:", { variable: value });
```

View logs:
```bash
supabase functions logs function-name --tail
```

## Performance

### Optimization Tips

1. **Use concurrent execution** for independent operations
2. **Cache API responses** where appropriate
3. **Batch database operations** when possible
4. **Use indexes** on frequently queried columns
5. **Implement circuit breakers** for external APIs

### Benchmarks

Typical execution times:
- Orchestrator status: < 100ms
- Asset scan: 2-5 seconds
- Panic close: < 5 seconds (requirement)

## Contributing

When adding new functionality:

1. Add shared code to `_shared/` directory
2. Write tests for all new code
3. Update type definitions in `types.ts`
4. Document new endpoints in this README
5. Update deployment guide if needed

## Resources

- [Supabase Edge Functions Docs](https://supabase.com/docs/guides/functions)
- [Deno Documentation](https://deno.land/manual)
- [Binance Futures API](https://binance-docs.github.io/apidocs/futures/en/)
- [Project Design Document](../../.kiro/specs/autonomous-trading-cluster/design.md)
