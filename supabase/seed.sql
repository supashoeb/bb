-- Seed data for local development and testing
-- This file populates the database with sample data for testing the trading cluster

-- ============================================================================
-- SEED: asset_metadata
-- Add sample asset metadata with GitHub repos
-- ============================================================================

INSERT INTO asset_metadata (symbol, github_repo, coingecko_id, metadata_json) VALUES
  ('BTCUSDT', 'bitcoin/bitcoin', 'bitcoin', '{"name": "Bitcoin", "category": "Layer 1"}'::jsonb),
  ('ETHUSDT', 'ethereum/go-ethereum', 'ethereum', '{"name": "Ethereum", "category": "Layer 1"}'::jsonb),
  ('SOLUSDT', 'solana-labs/solana', 'solana', '{"name": "Solana", "category": "Layer 1"}'::jsonb),
  ('AVAXUSDT', 'ava-labs/avalanchego', 'avalanche-2', '{"name": "Avalanche", "category": "Layer 1"}'::jsonb),
  ('MATICUSDT', 'maticnetwork/bor', 'matic-network', '{"name": "Polygon", "category": "Layer 2"}'::jsonb),
  ('LINKUSDT', 'smartcontractkit/chainlink', 'chainlink', '{"name": "Chainlink", "category": "Oracle"}'::jsonb),
  ('UNIUSDT', 'Uniswap/v3-core', 'uniswap', '{"name": "Uniswap", "category": "DEX"}'::jsonb),
  ('AAVEUSDT', 'aave/aave-v3-core', 'aave', '{"name": "Aave", "category": "Lending"}'::jsonb);

-- ============================================================================
-- SEED: assets
-- Add sample scanned assets with volume data
-- ============================================================================

INSERT INTO assets (symbol, volume_24h, last_price, scanned_at) VALUES
  ('BTCUSDT', 75000000000, 45000.50, NOW() - INTERVAL '5 minutes'),
  ('ETHUSDT', 35000000000, 2800.75, NOW() - INTERVAL '5 minutes'),
  ('SOLUSDT', 8000000000, 125.30, NOW() - INTERVAL '5 minutes'),
  ('AVAXUSDT', 2500000000, 38.45, NOW() - INTERVAL '5 minutes'),
  ('MATICUSDT', 1800000000, 0.85, NOW() - INTERVAL '5 minutes'),
  ('LINKUSDT', 1200000000, 18.50, NOW() - INTERVAL '5 minutes'),
  ('UNIUSDT', 900000000, 12.75, NOW() - INTERVAL '5 minutes'),
  ('AAVEUSDT', 600000000, 185.20, NOW() - INTERVAL '5 minutes');

-- ============================================================================
-- SEED: trades
-- Add sample historical trades for testing PnL charts
-- ============================================================================

-- Closed winning trades
INSERT INTO trades (
  symbol, side, entry, exit, quantity, leverage, pnl, pnl_percent,
  conviction_score, stop_loss, take_profit, status, opened_at, closed_at,
  binance_order_id, metadata_json
) VALUES
  (
    'BTCUSDT', 'LONG', 44000.00, 45500.00, 0.1, 5, 750.00, 3.41,
    75, 43500.00, 46000.00, 'closed',
    NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day',
    'TEST_ORDER_001',
    '{"researcher": "APPROVE", "analyst": "APPROVE", "risk_manager": "APPROVE"}'::jsonb
  ),
  (
    'ETHUSDT', 'LONG', 2700.00, 2850.00, 1.5, 3, 225.00, 5.56,
    82, 2650.00, 2900.00, 'closed',
    NOW() - INTERVAL '3 days', NOW() - INTERVAL '2 days',
    'TEST_ORDER_002',
    '{"researcher": "APPROVE", "analyst": "APPROVE", "risk_manager": "APPROVE"}'::jsonb
  ),
  (
    'SOLUSDT', 'SHORT', 130.00, 125.00, 10, 4, 200.00, 3.85,
    68, 132.50, 122.00, 'closed',
    NOW() - INTERVAL '5 days', NOW() - INTERVAL '4 days',
    'TEST_ORDER_003',
    '{"researcher": "APPROVE", "analyst": "APPROVE", "risk_manager": "APPROVE"}'::jsonb
  );

-- Closed losing trades
INSERT INTO trades (
  symbol, side, entry, exit, quantity, leverage, pnl, pnl_percent,
  conviction_score, stop_loss, take_profit, status, opened_at, closed_at,
  binance_order_id, metadata_json
) VALUES
  (
    'AVAXUSDT', 'LONG', 40.00, 38.50, 20, 5, -150.00, -3.75,
    65, 38.00, 42.00, 'closed',
    NOW() - INTERVAL '6 days', NOW() - INTERVAL '5 days',
    'TEST_ORDER_004',
    '{"researcher": "APPROVE", "analyst": "APPROVE", "risk_manager": "APPROVE"}'::jsonb
  ),
  (
    'LINKUSDT', 'SHORT', 18.00, 19.00, 50, 3, -150.00, -5.56,
    62, 19.50, 17.00, 'closed',
    NOW() - INTERVAL '7 days', NOW() - INTERVAL '6 days',
    'TEST_ORDER_005',
    '{"researcher": "APPROVE", "analyst": "APPROVE", "risk_manager": "APPROVE"}'::jsonb
  );

-- Open positions
INSERT INTO trades (
  symbol, side, entry, quantity, leverage, pnl, pnl_percent,
  conviction_score, stop_loss, take_profit, status, opened_at,
  binance_order_id, metadata_json
) VALUES
  (
    'BTCUSDT', 'LONG', 44800.00, 0.08, 5, 160.00, 0.89,
    78, 44200.00, 46500.00, 'open', NOW() - INTERVAL '3 hours',
    'TEST_ORDER_006',
    '{"researcher": "APPROVE", "analyst": "APPROVE", "risk_manager": "APPROVE"}'::jsonb
  ),
  (
    'ETHUSDT', 'LONG', 2780.00, 1.2, 4, 24.00, 0.72,
    71, 2730.00, 2900.00, 'open', NOW() - INTERVAL '1 hour',
    'TEST_ORDER_007',
    '{"researcher": "APPROVE", "analyst": "APPROVE", "risk_manager": "APPROVE"}'::jsonb
  );

-- ============================================================================
-- SEED: agent_logs
-- Add sample agent decision logs
-- ============================================================================

INSERT INTO agent_logs (agent_name, level, message, metadata, created_at) VALUES
  (
    'researcher', 'INFO', 'Asset BTCUSDT approved: 45 commits in last week',
    '{"symbol": "BTCUSDT", "commits": 45, "inflow_percent": 0.3}'::jsonb,
    NOW() - INTERVAL '3 hours'
  ),
  (
    'analyst', 'INFO', 'BTCUSDT conviction score: 78/100',
    '{"symbol": "BTCUSDT", "score": 78, "timeframes": {"15m": 75, "1h": 80, "4h": 85}}'::jsonb,
    NOW() - INTERVAL '3 hours'
  ),
  (
    'risk_manager', 'INFO', 'Position approved: size=0.08 BTC, leverage=5x',
    '{"symbol": "BTCUSDT", "size": 0.08, "leverage": 5, "stop_loss": 44200}'::jsonb,
    NOW() - INTERVAL '3 hours'
  ),
  (
    'researcher', 'WARNING', 'Asset DOGEUSDT vetoed: only 2 commits in last week',
    '{"symbol": "DOGEUSDT", "commits": 2, "reason": "Low development activity"}'::jsonb,
    NOW() - INTERVAL '2 hours'
  ),
  (
    'analyst', 'WARNING', 'ADAUSDT conviction score too low: 45/100',
    '{"symbol": "ADAUSDT", "score": 45, "reason": "Weak multi-timeframe alignment"}'::jsonb,
    NOW() - INTERVAL '1 hour'
  ),
  (
    'risk_manager', 'WARNING', 'XRPUSDT position vetoed: leverage exceeds 10x',
    '{"symbol": "XRPUSDT", "calculated_leverage": 12, "reason": "Max leverage constraint"}'::jsonb,
    NOW() - INTERVAL '30 minutes'
  ),
  (
    'researcher', 'INFO', 'Asset ETHUSDT approved: 120 commits in last week',
    '{"symbol": "ETHUSDT", "commits": 120, "inflow_percent": 0.5}'::jsonb,
    NOW() - INTERVAL '1 hour'
  ),
  (
    'analyst', 'INFO', 'ETHUSDT conviction score: 71/100',
    '{"symbol": "ETHUSDT", "score": 71, "timeframes": {"15m": 68, "1h": 72, "4h": 75}}'::jsonb,
    NOW() - INTERVAL '1 hour'
  ),
  (
    'risk_manager', 'INFO', 'Position approved: size=1.2 ETH, leverage=4x',
    '{"symbol": "ETHUSDT", "size": 1.2, "leverage": 4, "stop_loss": 2730}'::jsonb,
    NOW() - INTERVAL '1 hour'
  );

-- ============================================================================
-- SEED: market_memory
-- Add sample market memory records with embeddings
-- ============================================================================

-- Note: In production, embeddings would be generated by a sentence-transformer model
-- For seed data, we use random vectors for demonstration

INSERT INTO market_memory (
  symbol, embedding_vector, outcome_summary, pnl_percent, indicators_json, created_at
) VALUES
  (
    'BTCUSDT',
    array_fill(0.1, ARRAY[384])::vector,
    'Strong uptrend with high volume, all timeframes aligned',
    3.41,
    '{"vwap": 44500, "adx": 32, "squeeze": "fired", "ema200": 43000}'::jsonb,
    NOW() - INTERVAL '1 day'
  ),
  (
    'ETHUSDT',
    array_fill(0.2, ARRAY[384])::vector,
    'Bullish breakout from consolidation, increasing volume',
    5.56,
    '{"vwap": 2750, "adx": 28, "squeeze": "fired", "ema200": 2650}'::jsonb,
    NOW() - INTERVAL '2 days'
  ),
  (
    'SOLUSDT',
    array_fill(0.15, ARRAY[384])::vector,
    'Bearish reversal from resistance, declining volume',
    3.85,
    '{"vwap": 128, "adx": 26, "squeeze": "released", "ema200": 135}'::jsonb,
    NOW() - INTERVAL '4 days'
  ),
  (
    'AVAXUSDT',
    array_fill(0.05, ARRAY[384])::vector,
    'Failed breakout, stopped out at support level',
    -3.75,
    '{"vwap": 39, "adx": 22, "squeeze": "building", "ema200": 41}'::jsonb,
    NOW() - INTERVAL '5 days'
  ),
  (
    'LINKUSDT',
    array_fill(0.08, ARRAY[384])::vector,
    'Short squeeze, stopped out on unexpected rally',
    -5.56,
    '{"vwap": 18.5, "adx": 24, "squeeze": "fired", "ema200": 18}'::jsonb,
    NOW() - INTERVAL '6 days'
  );

-- ============================================================================
-- VERIFICATION QUERIES
-- Run these to verify seed data was inserted correctly
-- ============================================================================

-- Verify bot config
DO $$
BEGIN
  RAISE NOTICE 'Bot Config Count: %', (SELECT COUNT(*) FROM bot_config);
  RAISE NOTICE 'Asset Metadata Count: %', (SELECT COUNT(*) FROM asset_metadata);
  RAISE NOTICE 'Assets Count: %', (SELECT COUNT(*) FROM assets);
  RAISE NOTICE 'Trades Count: %', (SELECT COUNT(*) FROM trades);
  RAISE NOTICE 'Open Trades Count: %', (SELECT COUNT(*) FROM trades WHERE status = 'open');
  RAISE NOTICE 'Closed Trades Count: %', (SELECT COUNT(*) FROM trades WHERE status = 'closed');
  RAISE NOTICE 'Agent Logs Count: %', (SELECT COUNT(*) FROM agent_logs);
  RAISE NOTICE 'Market Memory Count: %', (SELECT COUNT(*) FROM market_memory);
END $$;
