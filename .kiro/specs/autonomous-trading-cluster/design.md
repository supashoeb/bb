# Design Document: Autonomous Trading Cluster

## Overview

The Autonomous Trading Cluster is a serverless, multi-agent cryptocurrency trading system that combines fundamental analysis, technical analysis, and risk management to execute trades on Binance Futures. The architecture follows a distributed agent pattern where specialized agents (Researcher, Analyst, Risk Manager) operate independently and reach consensus through an orchestrator before executing trades.

The system is built on three primary layers:
1. **Frontend Layer**: Next.js 15 dashboard hosted on Vercel providing real-time monitoring and full bot control
2. **Backend Layer**: Supabase Edge Functions (Deno runtime) hosting the orchestrator and agent logic
3. **Data Layer**: Supabase PostgreSQL with pgvector for trades, logs, and vector-based market memory

Key design principles:
- **Consensus-based execution**: All agents must approve before trade execution
- **Memory-augmented learning**: Historical pattern matching prevents repeated mistakes
- **Real-time visibility**: WebSocket-based updates for instant feedback
- **Serverless scalability**: Edge Functions auto-scale with demand
- **Security-first**: API keys stored in Supabase Vault, isolated margin trading

## Architecture

### System Architecture Diagram

```mermaid
graph TB
    subgraph "Frontend - Vercel"
        Dashboard[Next.js Dashboard]
        Controls[Bot Controls]
        Charts[Real-time Charts]
    end
    
    subgraph "Backend - Supabase Edge Functions"
        Orchestrator[Orchestrator]
        Scanner[Asset Scanner]
        Researcher[Researcher Agent]
        Analyst[Analyst Agent]
        RiskMgr[Risk Manager Agent]
    end
    
    subgraph "Data Layer - Supabase"
        DB[(PostgreSQL + pgvector)]
        Realtime[Realtime Subscriptions]
        Vault[Supabase Vault]
    end
    
    subgraph "External APIs"
        Binance[Binance Futures API]
        GitHub[GitHub API]
        Arkham[Arkham API]
    end
    
    Dashboard -->|HTTP/WebSocket| Orchestrator
    Controls -->|Start/Stop/Pause| Orchestrator
    Charts <-->|Subscribe| Realtime
    
    Orchestrator --> Scanner
    Orchestrator --> Researcher
    Orchestrator --> Analyst
    Orchestrator --> RiskMgr
    
    Scanner -->|Fetch Pairs| Binance
    Researcher -->|Commits| GitHub
    Researcher -->|Flows| Arkham
    Analyst -->|OHLCV| Binance
    RiskMgr -->|Account Info| Binance
    Orchestrator -->|Execute Trade| Binance
    
    Orchestrator <-->|Read/Write| DB
    Scanner -->|Store Pairs| DB
    Researcher -->|Log Decisions| DB
    Analyst -->|Log Decisions| DB
    RiskMgr -->|Log Decisions| DB
    
    DB -->|Publish| Realtime
    Orchestrator -->|Get Keys| Vault
```

### Component Interaction Flow

```mermaid
sequenceDiagram
    participant D as Dashboard
    participant O as Orchestrator
    participant S as Asset Scanner
    participant R as Researcher
    participant A as Analyst
    participant RM as Risk Manager
    participant B as Binance API
    participant DB as Supabase DB
    
    D->>O: Start Bot
    O->>DB: Update bot_state = 'running'
    
    loop Every Scan Interval
        O->>S: Scan Assets
        S->>B: Get Futures Pairs
        B-->>S: USDT Pairs
        S->>S: Filter by Volume > $50M
        S->>DB: Store Filtered Pairs
        
        loop For Each Asset
            O->>R: Evaluate Fundamentals
            R->>GitHub: Get Commits
            R->>Arkham: Get Flows
            alt VETO
                R-->>O: VETO (reason)
                O->>DB: Log Rejection
            else Approve
                R-->>O: Approve
                O->>A: Analyze Technicals
                A->>B: Get OHLCV Data
                A->>A: Calculate Indicators
                A->>A: Generate Conviction Score
                alt Score < 60
                    A-->>O: VETO (low conviction)
                    O->>DB: Log Rejection
                else Score >= 60
                    A-->>O: Approve (score)
                    O->>DB: Query Similar Patterns
                    alt High-Risk Pattern
                        O->>DB: Log High-Risk Flag
                    end
                    O->>RM: Calculate Position
                    RM->>B: Get Account Balance
                    RM->>RM: Calculate Size & Stops
                    alt Violates Constraints
                        RM-->>O: VETO (risk)
                        O->>DB: Log Rejection
                    else Approved
                        RM-->>O: Approve (size, stops)
                        O->>B: Execute Trade (Isolated Margin)
                        B-->>O: Trade Confirmation
                        O->>DB: Store Trade
                        O->>DB: Store Market Memory
                        DB->>D: Realtime Update
                    end
                end
            end
        end
    end
```

## Components and Interfaces

### 1. Orchestrator (Edge Function)

**Responsibility**: Coordinates agent execution, manages bot lifecycle, executes trades

**Interface**:
```typescript
// Edge Function Endpoints
POST /orchestrator/start
POST /orchestrator/stop
POST /orchestrator/pause
POST /orchestrator/panic-close
POST /orchestrator/set-mode
GET /orchestrator/status

// Internal Methods
async evaluateOpportunity(symbol: string): Promise<TradeDecision>
async executeConsensus(symbol: string): Promise<void>
async executeTrade(tradeParams: TradeParams): Promise<Trade>
async closeAllPositions(): Promise<void>
```

**State Management**:
- Bot state stored in `bot_config` table: `{id, state, mode, last_scan, config_json}`
- State transitions: `stopped -> running -> paused -> running -> stopped`

### 2. Asset Scanner

**Responsibility**: Discovers and filters tradeable assets from Binance

**Interface**:
```typescript
interface AssetScanner {
  async scanAssets(): Promise<Asset[]>
  async filterByVolume(pairs: Asset[], minVolume: number): Promise<Asset[]>
  async persistAssets(assets: Asset[]): Promise<void>
}

interface Asset {
  symbol: string
  volume24h: number
  lastPrice: number
  scannedAt: Date
}
```

**Configuration**:
- Scan interval: Environment variable `SCAN_INTERVAL_MS` (default: 300000 = 5 minutes)
- Volume threshold: $50,000,000
- Retry policy: Exponential backoff (1s, 2s, 4s, 8s, max 5 attempts)

### 3. Researcher Agent

**Responsibility**: Validates project fundamentals via GitHub and on-chain data

**Interface**:
```typescript
interface ResearcherAgent extends BaseAgent {
  async analyze(symbol: string): Promise<ResearchResult>
  async checkGitHubActivity(repo: string): Promise<GitHubMetrics>
  async checkOnChainFlows(symbol: string): Promise<FlowMetrics>
}

interface ResearchResult {
  decision: 'APPROVE' | 'VETO'
  reason?: string
  metadata: {
    weeklyCommits?: number
    exchangeInflowPercent?: number
    repoUrl?: string
  }
}
```

**Decision Logic**:
- VETO if: `weeklyCommits < 5 OR exchangeInflowPercent > 1.0`
- Requires mapping: `symbol -> GitHub repo` (stored in `asset_metadata` table)

### 4. Analyst Agent

**Responsibility**: Performs multi-timeframe technical analysis

**Interface**:
```typescript
interface AnalystAgent extends BaseAgent {
  async analyze(symbol: string): Promise<AnalysisResult>
  async calculateIndicators(
    ohlcv: OHLCV[], 
    timeframe: '15m' | '1h' | '4h'
  ): Promise<Indicators>
  async generateConvictionScore(
    indicators: Map<string, Indicators>
  ): Promise<number>
}

interface Indicators {
  vwapAnchored: number
  squeezeMomentum: number
  adx: number
  ema200: number
}

interface AnalysisResult {
  decision: 'APPROVE' | 'VETO'
  convictionScore: number
  indicators: Map<string, Indicators>
  recommendation: 'LONG' | 'SHORT' | 'NONE'
}
```

**Conviction Score Calculation**:
```
Score = (15m_weight * 15m_signal) + (1h_weight * 1h_signal) + (4h_weight * 4h_signal)
Weights: 15m=0.2, 1h=0.3, 4h=0.5 (higher timeframes weighted more)
Signal per timeframe: 0-100 based on indicator alignment
Threshold: Score >= 60 to approve
```

### 5. Risk Manager Agent

**Responsibility**: Calculates position sizing and risk parameters

**Interface**:
```typescript
interface RiskManagerAgent extends BaseAgent {
  async analyze(symbol: string, side: 'LONG' | 'SHORT'): Promise<RiskResult>
  async calculatePositionSize(
    balance: number, 
    price: number, 
    atr: number
  ): Promise<number>
  async calculateStopLoss(
    entry: number, 
    atr: number, 
    side: 'LONG' | 'SHORT'
  ): Promise<number>
}

interface RiskResult {
  decision: 'APPROVE' | 'VETO'
  positionSize: number
  leverage: number
  stopLoss: number
  takeProfit?: number
  notionalValue: number
}
```

**Risk Constraints**:
- Min notional: $5.10
- Max leverage: 10x
- Stop loss: `entry ± (2.5 * ATR)` depending on side
- Position size: `(balance * riskPercent) / (entry - stopLoss)`
- Risk per trade: 2% of account balance

### 6. Dashboard (Next.js)

**Responsibility**: Real-time monitoring and bot control

**Key Components**:
```typescript
// pages/index.tsx
export default function Dashboard() {
  return (
    <Layout>
      <BotControls />
      <ModeToggle />
      <StatusIndicator />
      <PnLChart />
      <AgentConsensusFeed />
      <OpenPositions />
      <PanicCloseButton />
    </Layout>
  )
}

// components/BotControls.tsx
interface BotControlsProps {
  onStart: () => Promise<void>
  onStop: () => Promise<void>
  onPause: () => Promise<void>
  currentState: 'running' | 'stopped' | 'paused'
}

// components/PnLChart.tsx
// Uses Recharts with real-time data from Supabase Realtime
// Subscribes to: trades table

// components/AgentConsensusFeed.tsx
// Subscribes to: agent_logs table
// Displays last 50 decisions with agent name, decision, reason
```

**Real-time Subscriptions**:
```typescript
// lib/supabase-realtime.ts
const tradesChannel = supabase
  .channel('trades-channel')
  .on('postgres_changes', 
    { event: 'INSERT', schema: 'public', table: 'trades' },
    (payload) => updatePnLChart(payload.new)
  )
  .subscribe()

const logsChannel = supabase
  .channel('logs-channel')
  .on('postgres_changes',
    { event: 'INSERT', schema: 'public', table: 'agent_logs' },
    (payload) => updateConsensusFeed(payload.new)
  )
  .subscribe()
```

## Data Models

### Database Schema

```sql
-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Bot configuration and state
CREATE TABLE bot_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state TEXT NOT NULL CHECK (state IN ('running', 'stopped', 'paused')),
  mode TEXT NOT NULL CHECK (mode IN ('testnet', 'mainnet')),
  last_scan TIMESTAMPTZ,
  config_json JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Scanned assets
CREATE TABLE assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol TEXT NOT NULL,
  volume_24h NUMERIC NOT NULL,
  last_price NUMERIC NOT NULL,
  scanned_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(symbol, scanned_at)
);

CREATE INDEX idx_assets_volume ON assets(volume_24h DESC);
CREATE INDEX idx_assets_scanned ON assets(scanned_at DESC);

-- Asset metadata (GitHub repos, etc.)
CREATE TABLE asset_metadata (
  symbol TEXT PRIMARY KEY,
  github_repo TEXT,
  coingecko_id TEXT,
  metadata_json JSONB,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Trades
CREATE TABLE trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('LONG', 'SHORT')),
  entry NUMERIC NOT NULL,
  exit NUMERIC,
  quantity NUMERIC NOT NULL,
  leverage INTEGER NOT NULL,
  pnl NUMERIC,
  pnl_percent NUMERIC,
  conviction_score INTEGER NOT NULL,
  stop_loss NUMERIC NOT NULL,
  take_profit NUMERIC,
  status TEXT NOT NULL CHECK (status IN ('open', 'closed', 'liquidated')),
  opened_at TIMESTAMPTZ DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  binance_order_id TEXT,
  metadata_json JSONB
);

CREATE INDEX idx_trades_symbol ON trades(symbol);
CREATE INDEX idx_trades_status ON trades(status);
CREATE INDEX idx_trades_opened ON trades(opened_at DESC);

-- Agent logs
CREATE TABLE agent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_name TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('INFO', 'WARNING', 'ERROR')),
  message TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_logs_agent ON agent_logs(agent_name);
CREATE INDEX idx_logs_level ON agent_logs(level);
CREATE INDEX idx_logs_created ON agent_logs(created_at DESC);

-- Market memory with vector embeddings
CREATE TABLE market_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol TEXT NOT NULL,
  embedding_vector vector(384), -- Using sentence-transformers dimension
  outcome_summary TEXT NOT NULL,
  pnl_percent NUMERIC NOT NULL,
  indicators_json JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_memory_symbol ON market_memory(symbol);
CREATE INDEX idx_memory_vector ON market_memory USING ivfflat (embedding_vector vector_cosine_ops);

-- Enable Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE trades;
ALTER PUBLICATION supabase_realtime ADD TABLE agent_logs;

-- Row Level Security (RLS)
ALTER TABLE bot_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE market_memory ENABLE ROW LEVEL SECURITY;

-- Policies (allow service role full access)
CREATE POLICY "Service role full access" ON bot_config FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access" ON trades FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access" ON agent_logs FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access" ON market_memory FOR ALL USING (auth.role() = 'service_role');

-- Anon read access for dashboard
CREATE POLICY "Anon read access" ON trades FOR SELECT USING (true);
CREATE POLICY "Anon read access" ON agent_logs FOR SELECT USING (true);
CREATE POLICY "Anon read access" ON bot_config FOR SELECT USING (true);
```

### TypeScript Types

```typescript
// types/trading.ts
export interface Trade {
  id: string
  symbol: string
  side: 'LONG' | 'SHORT'
  entry: number
  exit?: number
  quantity: number
  leverage: number
  pnl?: number
  pnlPercent?: number
  convictionScore: number
  stopLoss: number
  takeProfit?: number
  status: 'open' | 'closed' | 'liquidated'
  openedAt: Date
  closedAt?: Date
  binanceOrderId?: string
  metadataJson?: Record<string, any>
}

export interface AgentLog {
  id: string
  agentName: string
  level: 'INFO' | 'WARNING' | 'ERROR'
  message: string
  metadata?: Record<string, any>
  createdAt: Date
}

export interface MarketMemory {
  id: string
  symbol: string
  embeddingVector: number[]
  outcomeSummary: string
  pnlPercent: number
  indicatorsJson: Record<string, any>
  createdAt: Date
}

export interface BotConfig {
  id: string
  state: 'running' | 'stopped' | 'paused'
  mode: 'testnet' | 'mainnet'
  lastScan?: Date
  configJson?: Record<string, any>
  createdAt: Date
  updatedAt: Date
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*


### Property 1: Volume filtering correctness
*For any* list of assets with varying 24-hour volumes, the filtered output should contain only assets with volume exceeding $50,000,000.
**Validates: Requirements 1.2**

### Property 2: Asset persistence completeness
*For any* filtered asset list, all assets should appear in the database with valid timestamps after persistence.
**Validates: Requirements 1.3**

### Property 3: Exponential backoff on API failures
*For any* sequence of API failures, retry delays should follow exponential backoff pattern (1s, 2s, 4s, 8s, ...).
**Validates: Requirements 1.5**

### Property 4: Researcher VETO on low commit activity
*For any* asset with weekly commits fewer than 5, the Researcher Agent should return a VETO decision.
**Validates: Requirements 2.2**

### Property 5: Researcher VETO on high exchange inflow
*For any* asset with exchange inflow exceeding 1% of circulating supply, the Researcher Agent should return a VETO decision.
**Validates: Requirements 2.4**

### Property 6: Conviction score bounds
*For any* market conditions analyzed, the Analyst Agent's conviction score should be between 0 and 100 inclusive.
**Validates: Requirements 3.3**

### Property 7: Multi-timeframe alignment increases conviction
*For any* two market scenarios where one has aligned signals across timeframes and the other doesn't, the aligned scenario should produce a higher conviction score.
**Validates: Requirements 3.4**

### Property 8: Analyst VETO on low conviction
*For any* analysis with conviction score below 60, the Analyst Agent should reject the trading opportunity.
**Validates: Requirements 3.5**

### Property 9: Position size scales with balance
*For any* two account balances where one is larger, the larger balance should produce a larger position size (all else equal).
**Validates: Requirements 4.1**

### Property 10: Minimum notional enforcement
*For any* calculated position, the notional value (price × quantity) should be at least $5.10.
**Validates: Requirements 4.2**

### Property 11: Maximum leverage enforcement
*For any* calculated position, the leverage should not exceed 10x.
**Validates: Requirements 4.3**

### Property 12: Stop-loss distance formula
*For any* position with entry price and ATR, the stop-loss distance should equal 2.5 × ATR.
**Validates: Requirements 4.4**

### Property 13: Risk Manager VETO on constraint violations
*For any* position parameters that violate risk constraints (min notional, max leverage), the Risk Manager should return a VETO decision.
**Validates: Requirements 4.5**

### Property 14: Consensus requirement for execution
*For any* trading opportunity where at least one agent returns VETO, the trade should be aborted and not executed.
**Validates: Requirements 5.2**

### Property 15: Isolated margin flag on all trades
*For any* trade executed via Binance API, the request should include the Isolated Margin flag.
**Validates: Requirements 5.4**

### Property 16: Trade persistence after execution
*For any* executed trade, a corresponding record should appear in the trades table with all required fields.
**Validates: Requirements 5.5**

### Property 17: High-risk flagging on historical losses
*For any* trade opportunity with similar historical patterns that resulted in losses exceeding 5%, the opportunity should be flagged as high-risk.
**Validates: Requirements 6.3**

### Property 18: Market memory completeness
*For any* completed trade, a memory record should be created with embedding vector, outcome summary, and PnL percentage.
**Validates: Requirements 6.4, 6.5**

### Property 19: Agent decision logging completeness
*For any* agent decision, a log entry should be created with agent name, level, message, and metadata.
**Validates: Requirements 7.1, 7.2**

### Property 20: Error logs include stack traces
*For any* ERROR-level log entry, the metadata should include a full stack trace.
**Validates: Requirements 7.4**

### Property 21: Correct API endpoints by mode
*For any* trading mode (testnet or mainnet), the system should use the corresponding Binance API endpoints (testnet endpoints for testnet mode, production endpoints for mainnet mode).
**Validates: Requirements 8.3, 8.4**

### Property 22: Panic close timing
*For any* panic-close operation, all open positions should be closed within 5 seconds.
**Validates: Requirements 10.4**

### Property 23: Bot state persistence round-trip
*For any* bot state change (running, stopped, paused), persisting the state then reading it back should return the same state.
**Validates: Requirements 14.5, 14.6**

### Property 24: Control state matches bot state
*For any* bot state, the Dashboard controls should be enabled/disabled according to the state (only start enabled when stopped, all controls enabled when running).
**Validates: Requirements 14.4**

## Error Handling

### Error Categories and Strategies

**1. External API Failures**
- **Binance API**: Exponential backoff with max 5 retries, fallback to cached data for non-critical operations
- **GitHub API**: Rate limit handling (5000 req/hour), cache responses for 1 hour
- **Arkham API**: Graceful degradation - proceed without on-chain data if unavailable

**2. Database Errors**
- **Connection failures**: Retry with exponential backoff, alert operator after 3 failures
- **Query timeouts**: 30-second timeout, log slow queries for optimization
- **Constraint violations**: Log and skip, don't crash the system

**3. Trading Errors**
- **Insufficient balance**: VETO trade, log warning
- **Order rejection**: Log error with full context, don't retry automatically
- **Partial fills**: Track and log, update position accordingly
- **Liquidation**: Immediate notification, log full context for post-mortem

**4. Agent Errors**
- **Analysis failures**: Log error, treat as VETO for safety
- **Timeout**: 10-second timeout per agent, treat timeout as VETO
- **Invalid output**: Validate agent responses, treat invalid as VETO

### Error Recovery Patterns

```typescript
// Retry with exponential backoff
async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 5,
  baseDelay: number = 1000
): Promise<T> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn()
    } catch (error) {
      if (i === maxRetries - 1) throw error
      const delay = baseDelay * Math.pow(2, i)
      await sleep(delay)
    }
  }
  throw new Error('Max retries exceeded')
}

// Circuit breaker for external APIs
class CircuitBreaker {
  private failures = 0
  private lastFailure?: Date
  private readonly threshold = 5
  private readonly resetTimeout = 60000 // 1 minute
  
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.isOpen()) {
      throw new Error('Circuit breaker is open')
    }
    
    try {
      const result = await fn()
      this.onSuccess()
      return result
    } catch (error) {
      this.onFailure()
      throw error
    }
  }
  
  private isOpen(): boolean {
    if (this.failures < this.threshold) return false
    if (!this.lastFailure) return false
    
    const elapsed = Date.now() - this.lastFailure.getTime()
    if (elapsed > this.resetTimeout) {
      this.reset()
      return false
    }
    
    return true
  }
  
  private onSuccess() {
    this.failures = 0
    this.lastFailure = undefined
  }
  
  private onFailure() {
    this.failures++
    this.lastFailure = new Date()
  }
  
  private reset() {
    this.failures = 0
    this.lastFailure = undefined
  }
}
```

### Logging Strategy

**Log Levels**:
- **INFO**: Normal operations (trade executed, agent approved, scan completed)
- **WARNING**: Recoverable issues (API retry, high-risk pattern detected, low conviction)
- **ERROR**: Failures requiring attention (API exhausted, database error, trade rejection)

**Structured Logging Format**:
```typescript
interface LogEntry {
  timestamp: string
  level: 'INFO' | 'WARNING' | 'ERROR'
  component: string // 'orchestrator', 'researcher', 'analyst', 'risk_manager', 'scanner'
  message: string
  metadata: {
    symbol?: string
    tradeId?: string
    error?: string
    stackTrace?: string
    [key: string]: any
  }
}
```

## Testing Strategy

### Unit Testing

The system will use **Deno's built-in test framework** for Edge Functions and **Jest** for the Next.js dashboard.

**Unit Test Coverage**:
- Individual agent decision logic (Researcher, Analyst, Risk Manager)
- Indicator calculations (VWAP, Squeeze Momentum, ADX, EMA)
- Position sizing algorithms
- Stop-loss calculations
- Database query functions
- API client wrappers

**Example Unit Tests**:
```typescript
// Test Analyst conviction score calculation
Deno.test('Analyst: conviction score with aligned timeframes', () => {
  const indicators = {
    '15m': { signal: 80 },
    '1h': { signal: 85 },
    '4h': { signal: 90 }
  }
  const score = calculateConvictionScore(indicators)
  assertEquals(score >= 80, true)
})

// Test Risk Manager minimum notional
Deno.test('Risk Manager: enforces minimum notional', () => {
  const result = calculatePosition({
    balance: 100,
    price: 1.0,
    atr: 0.01
  })
  assertEquals(result.notionalValue >= 5.10, true)
})
```

### Property-Based Testing

The system will use **fast-check** (JavaScript/TypeScript property-based testing library) for comprehensive property validation.

**Configuration**:
- Minimum 100 iterations per property test
- Shrinking enabled for minimal counterexamples
- Seed-based reproducibility for failed tests

**Property Test Implementation**:
Each property test MUST be tagged with a comment referencing the design document property:

```typescript
import fc from 'fast-check'

// **Feature: autonomous-trading-cluster, Property 1: Volume filtering correctness**
Deno.test('Property 1: Volume filtering correctness', () => {
  fc.assert(
    fc.property(
      fc.array(fc.record({
        symbol: fc.string(),
        volume24h: fc.float({ min: 0, max: 200_000_000 })
      })),
      (assets) => {
        const filtered = filterByVolume(assets, 50_000_000)
        return filtered.every(asset => asset.volume24h > 50_000_000)
      }
    ),
    { numRuns: 100 }
  )
})

// **Feature: autonomous-trading-cluster, Property 6: Conviction score bounds**
Deno.test('Property 6: Conviction score bounds', () => {
  fc.assert(
    fc.property(
      fc.record({
        indicators15m: fc.record({ vwap: fc.float(), adx: fc.float() }),
        indicators1h: fc.record({ vwap: fc.float(), adx: fc.float() }),
        indicators4h: fc.record({ vwap: fc.float(), adx: fc.float() })
      }),
      (marketData) => {
        const score = analystAgent.generateConvictionScore(marketData)
        return score >= 0 && score <= 100
      }
    ),
    { numRuns: 100 }
  )
})

// **Feature: autonomous-trading-cluster, Property 11: Maximum leverage enforcement**
Deno.test('Property 11: Maximum leverage enforcement', () => {
  fc.assert(
    fc.property(
      fc.record({
        balance: fc.float({ min: 100, max: 100000 }),
        price: fc.float({ min: 0.01, max: 100000 }),
        atr: fc.float({ min: 0.001, max: 1000 })
      }),
      (params) => {
        const position = riskManager.calculatePosition(params)
        return position.leverage <= 10
      }
    ),
    { numRuns: 100 }
  )
})

// **Feature: autonomous-trading-cluster, Property 14: Consensus requirement for execution**
Deno.test('Property 14: Consensus requirement for execution', () => {
  fc.assert(
    fc.property(
      fc.record({
        researcherDecision: fc.constantFrom('APPROVE', 'VETO'),
        analystDecision: fc.constantFrom('APPROVE', 'VETO'),
        riskManagerDecision: fc.constantFrom('APPROVE', 'VETO')
      }),
      (decisions) => {
        const hasVeto = Object.values(decisions).includes('VETO')
        const tradeExecuted = orchestrator.evaluateConsensus(decisions)
        return hasVeto ? !tradeExecuted : tradeExecuted
      }
    ),
    { numRuns: 100 }
  )
})

// **Feature: autonomous-trading-cluster, Property 23: Bot state persistence round-trip**
Deno.test('Property 23: Bot state persistence round-trip', async () => {
  fc.assert(
    await fc.asyncProperty(
      fc.constantFrom('running', 'stopped', 'paused'),
      async (state) => {
        await persistBotState(state)
        const retrieved = await readBotState()
        return retrieved === state
      }
    ),
    { numRuns: 100 }
  )
})
```

### Integration Testing

**Integration Test Scenarios**:
- End-to-end trade flow: scan → research → analyze → risk check → execute
- Dashboard to Orchestrator communication
- Supabase Realtime subscriptions
- Panic-close full flow
- Mode switching (testnet ↔ mainnet)

**Test Environment**:
- Use Binance Testnet for integration tests
- Separate Supabase project for testing
- Mock external APIs (GitHub, Arkham) with realistic responses

### Testing Workflow

1. **Development**: Run unit tests on every file save
2. **Pre-commit**: Run all unit tests + property tests
3. **CI/CD**: Run full test suite including integration tests
4. **Production**: Monitor with real-time alerts on ERROR logs

## Deployment Architecture

### Infrastructure Overview

```mermaid
graph TB
    subgraph "Vercel"
        NextJS[Next.js Dashboard]
    end
    
    subgraph "Supabase"
        EdgeFn[Edge Functions<br/>Orchestrator + Agents]
        DB[(PostgreSQL + pgvector)]
        Realtime[Realtime Engine]
        Vault[Supabase Vault<br/>API Keys]
    end
    
    subgraph "External"
        Binance[Binance API]
        GitHub[GitHub API]
        Arkham[Arkham API]
    end
    
    NextJS <-->|HTTPS| EdgeFn
    NextJS <-->|WebSocket| Realtime
    EdgeFn <-->|SQL| DB
    EdgeFn -->|Secrets| Vault
    EdgeFn -->|HTTPS| Binance
    EdgeFn -->|HTTPS| GitHub
    EdgeFn -->|HTTPS| Arkham
    DB -->|Changes| Realtime
```

### Deployment Steps

**1. Supabase Setup**:
```bash
# Initialize Supabase project
supabase init

# Run migrations
supabase db push

# Deploy Edge Functions
supabase functions deploy orchestrator
supabase functions deploy asset-scanner
supabase functions deploy researcher-agent
supabase functions deploy analyst-agent
supabase functions deploy risk-manager-agent

# Store secrets in Vault
supabase secrets set BINANCE_API_KEY=xxx
supabase secrets set BINANCE_API_SECRET=xxx
supabase secrets set GITHUB_TOKEN=xxx
supabase secrets set ARKHAM_API_KEY=xxx
```

**2. Vercel Deployment**:
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy dashboard
cd dashboard
vercel --prod

# Set environment variables
vercel env add NEXT_PUBLIC_SUPABASE_URL
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY
```

### Environment Variables

**Dashboard (.env.local)**:
```
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=xxx
```

**Edge Functions (Supabase Vault)**:
```
BINANCE_API_KEY=xxx
BINANCE_API_SECRET=xxx
BINANCE_TESTNET_API_KEY=xxx
BINANCE_TESTNET_API_SECRET=xxx
GITHUB_TOKEN=xxx
ARKHAM_API_KEY=xxx
SCAN_INTERVAL_MS=300000
RISK_PERCENT_PER_TRADE=2.0
```

### Monitoring and Observability

**Metrics to Track**:
- Trade win rate and average PnL
- Agent VETO rates by agent type
- API latency (Binance, GitHub, Arkham)
- Database query performance
- Edge Function execution time
- Memory usage and vector search performance

**Alerting Rules**:
- Alert if no trades executed in 24 hours (possible system failure)
- Alert if error rate exceeds 10% in 1 hour
- Alert if any position approaches liquidation (unrealized loss > 80%)
- Alert if Binance API returns authentication errors
- Alert if database connection fails

**Dashboard Monitoring**:
- Real-time PnL chart with daily/weekly/monthly views
- Agent consensus feed (last 100 decisions)
- Open positions table with unrealized PnL
- System health indicators (API status, database status, bot state)
- Error log viewer with filtering by level and component

## Security Considerations

**API Key Management**:
- All API keys stored in Supabase Vault (encrypted at rest)
- Keys never exposed to frontend
- Separate keys for testnet and mainnet
- Key rotation supported without code changes

**Database Security**:
- Row Level Security (RLS) enabled on all tables
- Service role for Edge Functions (full access)
- Anon role for Dashboard (read-only access)
- No direct database access from frontend

**Trade Execution Security**:
- Isolated margin mode prevents account-wide liquidation
- Maximum leverage capped at 10x
- Minimum notional prevents dust trades
- Panic-close button for emergency exits

**Network Security**:
- HTTPS for all API communication
- WebSocket over TLS for Realtime
- CORS configured for Dashboard domain only
- Rate limiting on Edge Function endpoints

## Performance Optimization

**Database Optimization**:
- Indexes on frequently queried columns (symbol, timestamp, status)
- IVFFlat index on embedding vectors for fast similarity search
- Connection pooling via Supabase Pooler
- Query result caching for asset metadata

**Edge Function Optimization**:
- Concurrent agent execution using Promise.all()
- Cached indicator calculations (5-minute TTL)
- Batch database operations where possible
- Lazy loading of external API clients

**Frontend Optimization**:
- Server-side rendering for initial page load
- Incremental static regeneration for static content
- WebSocket connection reuse
- Chart data pagination (load last 100 trades initially)

**API Rate Limiting**:
- Binance: 1200 requests/minute (weight-based)
- GitHub: 5000 requests/hour (cached for 1 hour)
- Arkham: 100 requests/minute (graceful degradation if exceeded)

## Future Enhancements

**Phase 2 Features**:
- Multi-exchange support (Bybit, OKX)
- Advanced order types (limit orders, trailing stops)
- Portfolio rebalancing
- Backtesting engine with historical data
- Machine learning for conviction score optimization

**Phase 3 Features**:
- Social sentiment analysis (Twitter, Reddit)
- News event detection and reaction
- Multi-asset correlation analysis
- Automated strategy optimization
- Mobile app for monitoring

