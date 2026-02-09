-- Add RPC function for vector similarity search
-- This function enables efficient querying of similar market patterns

CREATE OR REPLACE FUNCTION find_similar_patterns(
  query_embedding vector(384),
  query_symbol TEXT,
  match_limit INT DEFAULT 10,
  similarity_threshold FLOAT DEFAULT 0.3
)
RETURNS TABLE (
  id UUID,
  symbol TEXT,
  distance FLOAT,
  outcome_summary TEXT,
  pnl_percent NUMERIC,
  indicators_json JSONB,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    m.id,
    m.symbol,
    (m.embedding_vector <=> query_embedding) AS distance,
    m.outcome_summary,
    m.pnl_percent,
    m.indicators_json,
    m.created_at
  FROM market_memory m
  WHERE m.symbol = query_symbol
    AND (m.embedding_vector <=> query_embedding) < similarity_threshold
  ORDER BY m.embedding_vector <=> query_embedding
  LIMIT match_limit;
END;
$$;

COMMENT ON FUNCTION find_similar_patterns IS 'Find similar historical market patterns using cosine distance on embedding vectors';
