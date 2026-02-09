// Market Memory System - Vector-based pattern matching for trade history
// Requirements: 6.1, 6.2, 6.3, 6.4, 6.5

import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import type {
  MarketMemory,
  MarketConditions,
  SimilarPattern,
  Indicators,
} from './types.ts';

/**
 * Generate a 384-dimensional embedding vector from market conditions
 * Uses indicator values and market context as input
 * Requirements: 6.4
 */
export function generateEmbedding(conditions: MarketConditions): number[] {
  // Create a normalized feature vector from market conditions
  // We'll use a deterministic approach to create 384 dimensions
  
  const features: number[] = [];
  
  // Extract indicator values for each timeframe (15m, 1h, 4h)
  const timeframes = ['15m', '1h', '4h'];
  
  for (const tf of timeframes) {
    const indicators = conditions.indicators[tf];
    if (indicators) {
      // Add normalized indicator values (4 indicators × 3 timeframes = 12 base features)
      features.push(normalizeValue(indicators.vwapAnchored, 0, 100000));
      features.push(normalizeValue(indicators.squeezeMomentum, -100, 100));
      features.push(normalizeValue(indicators.adx, 0, 100));
      features.push(normalizeValue(indicators.ema200, 0, 100000));
    } else {
      // If timeframe data is missing, add zeros
      features.push(0, 0, 0, 0);
    }
  }
  
  // Add price and volume features (2 more features)
  features.push(normalizeValue(conditions.price, 0, 100000));
  features.push(normalizeValue(conditions.volume, 0, 1000000000));
  
  // We now have 14 base features
  // To reach 384 dimensions, we'll create derived features
  
  // Add cross-timeframe relationships (combinations of indicators)
  for (let i = 0; i < timeframes.length - 1; i++) {
    const tf1 = conditions.indicators[timeframes[i]];
    const tf2 = conditions.indicators[timeframes[i + 1]];
    
    if (tf1 && tf2) {
      // Ratios and differences between timeframes
      features.push(safeRatio(tf1.vwapAnchored, tf2.vwapAnchored));
      features.push(safeDifference(tf1.squeezeMomentum, tf2.squeezeMomentum));
      features.push(safeRatio(tf1.adx, tf2.adx));
      features.push(safeRatio(tf1.ema200, tf2.ema200));
    } else {
      features.push(0, 0, 0, 0);
    }
  }
  
  // Add polynomial features (squares and products) for richer representation
  const baseFeatures = [...features];
  for (let i = 0; i < Math.min(baseFeatures.length, 30); i++) {
    features.push(baseFeatures[i] * baseFeatures[i]); // Square
    if (i < baseFeatures.length - 1) {
      features.push(baseFeatures[i] * baseFeatures[i + 1]); // Product with next
    }
  }
  
  // Pad or truncate to exactly 384 dimensions
  while (features.length < 384) {
    // Add harmonic features based on existing features
    const idx = features.length % baseFeatures.length;
    features.push(Math.sin(baseFeatures[idx] * Math.PI));
  }
  
  // Truncate if we exceeded 384
  const embedding = features.slice(0, 384);
  
  // Normalize the entire vector to unit length (L2 normalization)
  return normalizeVector(embedding);
}

/**
 * Normalize a value to [0, 1] range
 */
function normalizeValue(value: number, min: number, max: number): number {
  if (max === min) return 0;
  return Math.max(0, Math.min(1, (value - min) / (max - min)));
}

/**
 * Calculate safe ratio (handles division by zero)
 */
function safeRatio(a: number, b: number): number {
  if (b === 0 || !isFinite(b)) return 0;
  const ratio = a / b;
  return isFinite(ratio) ? Math.max(-10, Math.min(10, ratio)) / 10 : 0;
}

/**
 * Calculate safe difference (normalized)
 */
function safeDifference(a: number, b: number): number {
  const diff = a - b;
  return isFinite(diff) ? Math.max(-1, Math.min(1, diff / 100)) : 0;
}

/**
 * Normalize vector to unit length (L2 normalization)
 */
export function normalizeVector(vector: number[]): number[] {
  const magnitude = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0));
  if (magnitude === 0 || !isFinite(magnitude)) {
    return vector.map(() => 0);
  }
  return vector.map(val => val / magnitude);
}

/**
 * Query market_memory table for similar historical patterns
 * Uses pgvector cosine similarity search
 * Requirements: 6.1, 6.2
 */
export async function findSimilarPatterns(
  supabase: SupabaseClient,
  embedding: number[],
  symbol: string,
  limit: number = 10,
  similarityThreshold: number = 0.7
): Promise<SimilarPattern[]> {
  // Query using pgvector's cosine similarity operator (<=>)
  // Lower distance = higher similarity
  const { data, error } = await supabase
    .rpc('find_similar_patterns', {
      query_embedding: embedding,
      query_symbol: symbol,
      match_limit: limit,
      similarity_threshold: 1 - similarityThreshold, // Convert to distance
    });
  
  if (error) {
    console.error('Error finding similar patterns:', error);
    throw new Error(`Failed to find similar patterns: ${error.message}`);
  }
  
  return (data || []).map((row: any) => ({
    id: row.id,
    symbol: row.symbol,
    similarity: 1 - row.distance, // Convert distance back to similarity
    outcomeSummary: row.outcome_summary,
    pnlPercent: row.pnl_percent,
    indicatorsJson: row.indicators_json,
    createdAt: new Date(row.created_at),
  }));
}

/**
 * Check if similar patterns resulted in losses > 5%
 * Flag opportunities as high-risk when detected
 * Requirements: 6.3
 */
export function detectHighRiskPattern(
  similarPatterns: SimilarPattern[],
  lossThreshold: number = -5.0
): { isHighRisk: boolean; reason?: string; lossCount: number } {
  if (similarPatterns.length === 0) {
    return { isHighRisk: false, lossCount: 0 };
  }
  
  // Count patterns that resulted in significant losses
  const significantLosses = similarPatterns.filter(
    pattern => pattern.pnlPercent < lossThreshold
  );
  
  if (significantLosses.length > 0) {
    const avgLoss = significantLosses.reduce((sum, p) => sum + p.pnlPercent, 0) / significantLosses.length;
    return {
      isHighRisk: true,
      reason: `Found ${significantLosses.length} similar pattern(s) with losses > ${Math.abs(lossThreshold)}% (avg: ${avgLoss.toFixed(2)}%)`,
      lossCount: significantLosses.length,
    };
  }
  
  return { isHighRisk: false, lossCount: 0 };
}

/**
 * Create a market memory record after trade completion
 * Generate embedding and store with outcome summary and PnL percentage
 * Requirements: 6.4, 6.5
 */
export async function createMemoryRecord(
  supabase: SupabaseClient,
  conditions: MarketConditions,
  outcomeSummary: string,
  pnlPercent: number
): Promise<MarketMemory> {
  // Generate embedding from market conditions
  const embedding = generateEmbedding(conditions);
  
  // Insert into market_memory table
  const { data, error } = await supabase
    .from('market_memory')
    .insert({
      symbol: conditions.symbol,
      embedding_vector: embedding,
      outcome_summary: outcomeSummary,
      pnl_percent: pnlPercent,
      indicators_json: conditions.indicators,
    })
    .select()
    .single();
  
  if (error) {
    console.error('Error creating memory record:', error);
    throw new Error(`Failed to create memory record: ${error.message}`);
  }
  
  return {
    id: data.id,
    symbol: data.symbol,
    embeddingVector: data.embedding_vector,
    outcomeSummary: data.outcome_summary,
    pnlPercent: data.pnl_percent,
    indicatorsJson: data.indicators_json,
    createdAt: new Date(data.created_at),
  };
}

/**
 * Query market memory before trade execution
 * Returns high-risk flag and similar patterns
 */
export async function queryMarketMemory(
  supabase: SupabaseClient,
  conditions: MarketConditions,
  options: {
    limit?: number;
    similarityThreshold?: number;
    lossThreshold?: number;
  } = {}
): Promise<{
  similarPatterns: SimilarPattern[];
  highRisk: { isHighRisk: boolean; reason?: string; lossCount: number };
}> {
  const {
    limit = 10,
    similarityThreshold = 0.7,
    lossThreshold = -5.0,
  } = options;
  
  // Generate embedding for current conditions
  const embedding = generateEmbedding(conditions);
  
  // Find similar patterns
  const similarPatterns = await findSimilarPatterns(
    supabase,
    embedding,
    conditions.symbol,
    limit,
    similarityThreshold
  );
  
  // Detect high-risk patterns
  const highRisk = detectHighRiskPattern(similarPatterns, lossThreshold);
  
  return { similarPatterns, highRisk };
}
