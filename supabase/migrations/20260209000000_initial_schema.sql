-- Autonomous Trading Cluster - Initial Database Schema
-- This migration creates all tables, indexes, RLS policies, and Realtime configuration

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- TABLE: bot_config
-- Stores bot state and configuration
-- ============================================================================
CREATE TABLE bot_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state TEXT NOT NULL CHECK (state IN ('running', 'stopped', 'paused')),
  mode TEXT NOT NULL CHECK (mode IN ('testnet', 'mainnet')),
  last_scan TIMESTAMPTZ,
  config_json JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for state queries
CREATE INDEX idx_bot_config_state ON bot_config(state);

-- ============================================================================
-- TABLE: assets
-- Stores scanned tradeable assets from Binance
-- ============================================================================
CREATE TABLE assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol TEXT NOT NULL,
  volume_24h NUMERIC NOT NULL,
  last_price NUMERIC NOT NULL,
  scanned_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(symbol, scanned_at)
);

-- Create indexes for performance optimization
CREATE INDEX idx_assets_volume ON assets(volume_24h DESC);
CREATE INDEX idx_assets_scanned ON assets(scanned_at DESC);
CREATE INDEX idx_assets_symbol ON assets(symbol);

-- ============================================================================
-- TABLE: asset_metadata
-- Stores additional metadata for assets (GitHub repos, etc.)
-- ============================================================================
CREATE TABLE asset_metadata (
  symbol TEXT PRIMARY KEY,
  github_repo TEXT,
  coingecko_id TEXT,
  metadata_json JSONB,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for metadata queries
CREATE INDEX idx_asset_metadata_updated ON asset_metadata(updated_at DESC);

-- ============================================================================
-- TABLE: trades
-- Stores all executed trades with full details
-- ============================================================================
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

-- Create indexes for performance optimization
CREATE INDEX idx_trades_symbol ON trades(symbol);
CREATE INDEX idx_trades_status ON trades(status);
CREATE INDEX idx_trades_opened ON trades(opened_at DESC);
CREATE INDEX idx_trades_closed ON trades(closed_at DESC) WHERE closed_at IS NOT NULL;
CREATE INDEX idx_trades_pnl ON trades(pnl) WHERE pnl IS NOT NULL;

-- ============================================================================
-- TABLE: agent_logs
-- Stores all agent decision logs for auditing
-- ============================================================================
CREATE TABLE agent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_name TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('INFO', 'WARNING', 'ERROR')),
  message TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance optimization
CREATE INDEX idx_logs_agent ON agent_logs(agent_name);
CREATE INDEX idx_logs_level ON agent_logs(level);
CREATE INDEX idx_logs_created ON agent_logs(created_at DESC);
CREATE INDEX idx_logs_agent_created ON agent_logs(agent_name, created_at DESC);

-- ============================================================================
-- TABLE: market_memory
-- Stores historical market patterns with vector embeddings
-- ============================================================================
CREATE TABLE market_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol TEXT NOT NULL,
  embedding_vector vector(384), -- Using sentence-transformers dimension
  outcome_summary TEXT NOT NULL,
  pnl_percent NUMERIC NOT NULL,
  indicators_json JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance optimization
CREATE INDEX idx_memory_symbol ON market_memory(symbol);
CREATE INDEX idx_memory_created ON market_memory(created_at DESC);
CREATE INDEX idx_memory_pnl ON market_memory(pnl_percent);

-- Create vector similarity search index using IVFFlat
-- This enables fast cosine similarity searches on embedding vectors
CREATE INDEX idx_memory_vector ON market_memory 
  USING ivfflat (embedding_vector vector_cosine_ops)
  WITH (lists = 100);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE bot_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_metadata ENABLE ROW LEVEL SECURITY;
ALTER TABLE trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE market_memory ENABLE ROW LEVEL SECURITY;

-- Service role policies (full access for Edge Functions)
CREATE POLICY "Service role full access on bot_config" 
  ON bot_config FOR ALL 
  USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on assets" 
  ON assets FOR ALL 
  USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on asset_metadata" 
  ON asset_metadata FOR ALL 
  USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on trades" 
  ON trades FOR ALL 
  USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on agent_logs" 
  ON agent_logs FOR ALL 
  USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on market_memory" 
  ON market_memory FOR ALL 
  USING (auth.role() = 'service_role');

-- Anon role policies (read-only access for Dashboard)
CREATE POLICY "Anon read access on bot_config" 
  ON bot_config FOR SELECT 
  USING (true);

CREATE POLICY "Anon read access on assets" 
  ON assets FOR SELECT 
  USING (true);

CREATE POLICY "Anon read access on asset_metadata" 
  ON asset_metadata FOR SELECT 
  USING (true);

CREATE POLICY "Anon read access on trades" 
  ON trades FOR SELECT 
  USING (true);

CREATE POLICY "Anon read access on agent_logs" 
  ON agent_logs FOR SELECT 
  USING (true);

CREATE POLICY "Anon read access on market_memory" 
  ON market_memory FOR SELECT 
  USING (true);

-- ============================================================================
-- REALTIME SUBSCRIPTIONS
-- Enable real-time updates for trades and agent_logs tables
-- ============================================================================

-- Enable Realtime on trades table
ALTER PUBLICATION supabase_realtime ADD TABLE trades;

-- Enable Realtime on agent_logs table
ALTER PUBLICATION supabase_realtime ADD TABLE agent_logs;

-- ============================================================================
-- FUNCTIONS AND TRIGGERS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for bot_config updated_at
CREATE TRIGGER update_bot_config_updated_at
  BEFORE UPDATE ON bot_config
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Trigger for asset_metadata updated_at
CREATE TRIGGER update_asset_metadata_updated_at
  BEFORE UPDATE ON asset_metadata
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- INITIAL DATA
-- Insert default bot configuration
-- ============================================================================

INSERT INTO bot_config (state, mode, config_json)
VALUES (
  'stopped',
  'testnet',
  '{
    "scan_interval_ms": 300000,
    "risk_percent_per_trade": 2.0,
    "max_open_positions": 5,
    "min_volume_threshold": 50000000
  }'::jsonb
);

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON TABLE bot_config IS 'Stores bot state and configuration settings';
COMMENT ON TABLE assets IS 'Stores scanned tradeable assets from Binance with volume data';
COMMENT ON TABLE asset_metadata IS 'Stores additional metadata for assets including GitHub repos';
COMMENT ON TABLE trades IS 'Stores all executed trades with entry, exit, and PnL data';
COMMENT ON TABLE agent_logs IS 'Stores all agent decision logs for auditing and debugging';
COMMENT ON TABLE market_memory IS 'Stores historical market patterns with vector embeddings for similarity search';

COMMENT ON COLUMN market_memory.embedding_vector IS '384-dimensional vector for similarity search using sentence-transformers';
COMMENT ON COLUMN trades.conviction_score IS 'Analyst agent conviction score (0-100) at time of trade execution';
COMMENT ON COLUMN trades.metadata_json IS 'Additional trade metadata including agent decisions and market conditions';
