# Shared Utilities

This directory contains shared TypeScript types and utilities used across all Supabase Edge Functions.

## Files

- **types.ts**: Core type definitions for trades, agents, API responses, and more
- **error-handling.ts**: Error handling utilities including retry logic and circuit breaker
- **logging.ts**: Structured logging utilities for consistent log formatting
- **base-agent.ts**: Abstract base class for all trading agents with timeout handling
- **agent-registry.ts**: Registry for dynamic agent management and lookup
- **binance-client.ts**: Binance Futures API client with testnet/mainnet support
- **github-client.ts**: GitHub API client for repository analysis
- **arkham-client.ts**: Arkham API client for on-chain flow data
- **technical-indicators.ts**: Technical analysis indicators (VWAP, ADX, EMA, Squeeze Momentum, ATR)
- **asset-scanner.ts**: Asset discovery and volume filtering
- **researcher-agent.ts**: Fundamental analysis agent (GitHub commits, on-chain flows)
- **analyst-agent.ts**: Technical analysis agent (multi-timeframe indicators, conviction scoring)
- **risk-manager-agent.ts**: Risk management agent (position sizing, leverage, stop-loss)
- **error-handling.test.ts**: Property-based tests for error handling utilities
- **base-agent.test.ts**: Unit tests for BaseAgent class
- **agent-registry.test.ts**: Unit tests for AgentRegistry class
- **asset-scanner.test.ts**: Property-based tests for asset scanner
- **researcher-agent.test.ts**: Property-based tests for researcher agent
- **analyst-agent.test.ts**: Property-based tests for analyst agent
- **risk-manager-agent.test.ts**: Property-based tests for risk manager agent
- **technical-indicators.test.ts**: Unit tests for technical indicators

## Testing

The tests are written for Deno (Supabase Edge Functions runtime). To run tests:

### Prerequisites

Install Deno:
```bash
# Windows (PowerShell)
irm https://deno.land/install.ps1 | iex

# macOS/Linux
curl -fsSL https://deno.land/install.sh | sh
```

### Running Tests

```bash
# Run all tests
deno task test

# Run tests in watch mode
deno task test:watch

# Run specific test file
deno test --allow-all supabase/functions/_shared/error-handling.test.ts
```

## Usage Examples

### Types

```typescript
import { Trade, AgentDecision, BotConfig } from '../_shared/types.ts';

const trade: Trade = {
  id: '123',
  symbol: 'BTCUSDT',
  side: 'LONG',
  entry: 50000,
  quantity: 0.1,
  leverage: 5,
  convictionScore: 75,
  stopLoss: 48000,
  status: 'open',
  openedAt: new Date(),
};
```

### Error Handling

```typescript
import { withRetry, CircuitBreaker } from '../_shared/error-handling.ts';

// Retry with exponential backoff
const data = await withRetry(
  async () => await fetch('https://api.example.com/data'),
  5, // max retries
  1000 // base delay (ms)
);

// Circuit breaker for external API
const binanceBreaker = new CircuitBreaker('binance', 5, 60000);
const result = await binanceBreaker.execute(async () => {
  return await callBinanceApi();
});
```

### Logging

```typescript
import { createLogger } from '../_shared/logging.ts';

const logger = createLogger('my-component');

logger.info('Operation started', { userId: '123' });
logger.warning('Rate limit approaching', { remaining: 10 });
logger.error('API call failed', error, { endpoint: '/api/data' });
```

### BaseAgent

```typescript
import { BaseAgent } from '../_shared/base-agent.ts';
import { AgentResult } from '../_shared/types.ts';

// Create a custom agent by extending BaseAgent
class MyCustomAgent extends BaseAgent {
  async analyze(symbol: string, context?: Record<string, any>): Promise<AgentResult> {
    // Implement your analysis logic here
    const isValid = await this.performAnalysis(symbol);
    
    return {
      decision: isValid ? 'APPROVE' : 'VETO',
      reason: isValid ? 'Analysis passed' : 'Analysis failed',
      metadata: { symbol, ...context }
    };
  }
  
  private async performAnalysis(symbol: string): Promise<boolean> {
    // Your analysis logic
    return true;
  }
}

// Use the agent
const agent = new MyCustomAgent('my-agent', supabaseUrl, supabaseKey);
const result = await agent.decide('BTCUSDT'); // Automatically handles timeout and logging
```

### AgentRegistry

```typescript
import { getAgentRegistry } from '../_shared/agent-registry.ts';
import { ResearcherAgent } from './researcher-agent.ts';
import { AnalystAgent } from './analyst-agent.ts';
import { RiskManagerAgent } from './risk-manager-agent.ts';

// Get the global registry
const registry = getAgentRegistry();

// Register agents
const researcher = new ResearcherAgent(supabaseUrl, supabaseKey);
const analyst = new AnalystAgent(supabaseUrl, supabaseKey);
const riskManager = new RiskManagerAgent(supabaseUrl, supabaseKey);

registry.register(researcher);
registry.register(analyst);
registry.register(riskManager);

// Look up agents
const agent = registry.get('RiskManager');

// Get all registered agents
const allAgents = registry.getAllAgents();

// Filter agents by pattern
const tradingAgents = registry.getByPattern(/.*Agent$/);
```

### Risk Manager Agent

```typescript
import { RiskManagerAgent } from '../_shared/risk-manager-agent.ts';
import { BinanceClient } from '../_shared/binance-client.ts';

// Create risk manager agent
const riskManager = new RiskManagerAgent(supabaseUrl, supabaseKey);

// Create Binance client
const binanceClient = new BinanceClient(apiKey, apiSecret, 'testnet');

// Get OHLCV candles for ATR calculation
const candles = await binanceClient.getKlines('BTCUSDT', '1h', 50);

// Analyze risk for a trading opportunity
const result = await riskManager.analyze('BTCUSDT', {
  side: 'LONG',
  price: 50000,
  candles: candles.map(k => ({
    timestamp: k.openTime,
    open: parseFloat(k.open),
    high: parseFloat(k.high),
    low: parseFloat(k.low),
    close: parseFloat(k.close),
    volume: parseFloat(k.volume),
  })),
  binanceClient,
});

if (result.decision === 'APPROVE') {
  console.log('Position approved:', {
    size: result.positionSize,
    leverage: result.leverage,
    stopLoss: result.stopLoss,
    notional: result.notionalValue,
  });
} else {
  console.log('Position vetoed:', result.reason);
}

// Direct calculations
const positionSize = riskManager.calculatePositionSize(1000, 50000, 100);
const stopLoss = riskManager.calculateStopLoss(50000, 100, 'LONG');
const isValid = riskManager.validateConstraints(500, 5);
```

## Property-Based Testing

The error handling utilities include property-based tests using fast-check:

- **Property 3: Exponential backoff on API failures** - Validates that retry delays follow exponential backoff pattern (1s, 2s, 4s, 8s, ...)

These tests run 100 iterations with random inputs to ensure correctness across a wide range of scenarios.


## Risk Manager Agent

The Risk Manager Agent calculates position sizing and validates risk constraints:

### Features
- **Position Sizing**: Calculates position size based on 2% account risk
- **Leverage Control**: Enforces maximum 10x leverage
- **Minimum Notional**: Ensures positions meet $5.10 minimum
- **Stop-Loss Calculation**: Uses 2.5 × ATR for stop-loss distance
- **Constraint Validation**: Returns VETO if any risk constraint is violated

### Risk Parameters
- Risk per trade: 2% of account balance
- Minimum notional value: $5.10
- Maximum leverage: 10x
- Stop-loss multiplier: 2.5 × ATR
- ATR period: 14 candles

### Property-Based Tests
- **Property 9**: Position size scales with balance
- **Property 10**: Minimum notional enforcement
- **Property 11**: Maximum leverage enforcement
- **Property 12**: Stop-loss distance formula (2.5 × ATR)
- **Property 13**: VETO on constraint violations

All property tests run 100 iterations with random inputs to ensure correctness.
