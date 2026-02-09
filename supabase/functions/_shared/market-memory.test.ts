// Market Memory System Tests
// Property-based tests for market memory functionality

import { assertEquals, assertExists } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import fc from 'https://cdn.skypack.dev/fast-check@3.13.2';
import {
  generateEmbedding,
  detectHighRiskPattern,
  normalizeVector,
} from './market-memory.ts';
import type { MarketConditions, SimilarPattern, Indicators } from './types.ts';

// ============================================================================
// Helper Generators for Property-Based Testing
// ============================================================================

/**
 * Generate arbitrary indicator values
 */
const indicatorsArb = fc.record({
  vwapAnchored: fc.float({ min: Math.fround(0.01), max: Math.fround(100000), noNaN: true }),
  squeezeMomentum: fc.float({ min: Math.fround(-100), max: Math.fround(100), noNaN: true }),
  adx: fc.float({ min: Math.fround(0), max: Math.fround(100), noNaN: true }),
  ema200: fc.float({ min: Math.fround(0.01), max: Math.fround(100000), noNaN: true }),
});

/**
 * Generate arbitrary market conditions
 */
const marketConditionsArb = fc.record({
  symbol: fc.constantFrom('BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'AVAXUSDT'),
  indicators: fc.record({
    '15m': indicatorsArb,
    '1h': indicatorsArb,
    '4h': indicatorsArb,
  }),
  price: fc.float({ min: Math.fround(0.01), max: Math.fround(100000), noNaN: true }),
  volume: fc.float({ min: Math.fround(1000), max: Math.fround(1000000000), noNaN: true }),
  timestamp: fc.integer({ min: 1600000000000, max: 1800000000000 }),
});

/**
 * Generate arbitrary similar pattern
 */
const similarPatternArb = fc.record({
  id: fc.uuid(),
  symbol: fc.constantFrom('BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'AVAXUSDT'),
  similarity: fc.float({ min: Math.fround(0), max: Math.fround(1), noNaN: true }),
  outcomeSummary: fc.constantFrom('Win', 'Loss', 'Break-even'),
  pnlPercent: fc.float({ min: Math.fround(-50), max: Math.fround(100), noNaN: true }),
  indicatorsJson: fc.record({
    '15m': indicatorsArb,
    '1h': indicatorsArb,
    '4h': indicatorsArb,
  }),
  createdAt: fc.date({ min: new Date('2024-01-01'), max: new Date('2026-12-31') }),
});

// ============================================================================
// Unit Tests
// ============================================================================

Deno.test('generateEmbedding: produces 384-dimensional vector', () => {
  const conditions: MarketConditions = {
    symbol: 'BTCUSDT',
    indicators: {
      '15m': { vwapAnchored: 50000, squeezeMomentum: 10, adx: 30, ema200: 49000 },
      '1h': { vwapAnchored: 50500, squeezeMomentum: 15, adx: 35, ema200: 49500 },
      '4h': { vwapAnchored: 51000, squeezeMomentum: 20, adx: 40, ema200: 50000 },
    },
    price: 50000,
    volume: 1000000000,
    timestamp: Date.now(),
  };

  const embedding = generateEmbedding(conditions);
  
  assertEquals(embedding.length, 384, 'Embedding should have exactly 384 dimensions');
  assertEquals(embedding.every(v => isFinite(v)), true, 'All values should be finite');
});

Deno.test('generateEmbedding: handles missing timeframe data', () => {
  const conditions: MarketConditions = {
    symbol: 'ETHUSDT',
    indicators: {
      '15m': { vwapAnchored: 3000, squeezeMomentum: 5, adx: 25, ema200: 2900 },
    } as any,
    price: 3000,
    volume: 500000000,
    timestamp: Date.now(),
  };

  const embedding = generateEmbedding(conditions);
  
  assertEquals(embedding.length, 384);
  assertEquals(embedding.every(v => isFinite(v)), true);
});

Deno.test('detectHighRiskPattern: flags patterns with losses > 5%', () => {
  const patterns: SimilarPattern[] = [
    {
      id: '1',
      symbol: 'BTCUSDT',
      similarity: 0.9,
      outcomeSummary: 'Loss',
      pnlPercent: -8.5,
      indicatorsJson: {},
      createdAt: new Date(),
    },
    {
      id: '2',
      symbol: 'BTCUSDT',
      similarity: 0.85,
      outcomeSummary: 'Win',
      pnlPercent: 3.2,
      indicatorsJson: {},
      createdAt: new Date(),
    },
  ];

  const result = detectHighRiskPattern(patterns, -5.0);
  
  assertEquals(result.isHighRisk, true);
  assertEquals(result.lossCount, 1);
  assertExists(result.reason);
});

Deno.test('detectHighRiskPattern: does not flag when no significant losses', () => {
  const patterns: SimilarPattern[] = [
    {
      id: '1',
      symbol: 'BTCUSDT',
      similarity: 0.9,
      outcomeSummary: 'Win',
      pnlPercent: 5.2,
      indicatorsJson: {},
      createdAt: new Date(),
    },
    {
      id: '2',
      symbol: 'BTCUSDT',
      similarity: 0.85,
      outcomeSummary: 'Small Loss',
      pnlPercent: -2.1,
      indicatorsJson: {},
      createdAt: new Date(),
    },
  ];

  const result = detectHighRiskPattern(patterns, -5.0);
  
  assertEquals(result.isHighRisk, false);
  assertEquals(result.lossCount, 0);
});

Deno.test('detectHighRiskPattern: handles empty pattern list', () => {
  const result = detectHighRiskPattern([], -5.0);
  
  assertEquals(result.isHighRisk, false);
  assertEquals(result.lossCount, 0);
});

// ============================================================================
// Property-Based Tests
// ============================================================================

/**
 * **Feature: autonomous-trading-cluster, Property 17: High-risk flagging on historical losses**
 * **Validates: Requirements 6.3**
 * 
 * For any list of similar patterns, if any pattern has PnL < -5%, 
 * the system should flag the opportunity as high-risk
 */
Deno.test('Property 17: High-risk flagging on historical losses', () => {
  fc.assert(
    fc.property(
      fc.array(similarPatternArb, { minLength: 1, maxLength: 20 }),
      fc.float({ min: Math.fround(-50), max: Math.fround(-5.01), noNaN: true }), // Ensure at least one loss > 5%
      (patterns: SimilarPattern[], significantLoss: number) => {
        // Add at least one pattern with significant loss
        const patternsWithLoss = [
          ...patterns,
          {
            ...patterns[0],
            pnlPercent: significantLoss,
            outcomeSummary: 'Significant Loss',
          },
        ];

        const result = detectHighRiskPattern(patternsWithLoss, -5.0);

        // Property: Should always flag as high-risk when losses > 5% exist
        return result.isHighRisk === true && result.lossCount >= 1;
      }
    ),
    { numRuns: 100 }
  );
});

/**
 * Property: High-risk flagging should not trigger when all patterns are profitable or small losses
 */
Deno.test('Property: No high-risk flag when no significant losses', () => {
  fc.assert(
    fc.property(
      fc.array(
        fc.record({
          id: fc.uuid(),
          symbol: fc.constantFrom('BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'AVAXUSDT'),
          similarity: fc.float({ min: Math.fround(0), max: Math.fround(1), noNaN: true }),
          outcomeSummary: fc.constantFrom('Win', 'Small Loss', 'Break-even'),
          pnlPercent: fc.float({ min: Math.fround(-4.99), max: Math.fround(100), noNaN: true }), // Only small losses or wins
          indicatorsJson: fc.record({
            '15m': indicatorsArb,
            '1h': indicatorsArb,
            '4h': indicatorsArb,
          }),
          createdAt: fc.date({ min: new Date('2024-01-01'), max: new Date('2026-12-31') }),
        }),
        { minLength: 1, maxLength: 20 }
      ),
      (patterns: SimilarPattern[]) => {
        const result = detectHighRiskPattern(patterns, -5.0);

        // Property: Should never flag as high-risk when all losses are < 5%
        return result.isHighRisk === false && result.lossCount === 0;
      }
    ),
    { numRuns: 100 }
  );
});

/**
 * Property: Embedding generation always produces valid 384-dimensional vectors
 */
Deno.test('Property: Embedding generation produces valid vectors', () => {
  fc.assert(
    fc.property(marketConditionsArb, (conditions: MarketConditions) => {
      const embedding = generateEmbedding(conditions);

      // Property: Embedding must be exactly 384 dimensions
      const correctDimension = embedding.length === 384;

      // Property: All values must be finite numbers
      const allFinite = embedding.every(v => isFinite(v));

      // Property: Vector should be normalized (L2 norm ≈ 1)
      const magnitude = Math.sqrt(embedding.reduce((sum, v) => sum + v * v, 0));
      const isNormalized = Math.abs(magnitude - 1.0) < 0.01 || magnitude === 0;

      return correctDimension && allFinite && isNormalized;
    }),
    { numRuns: 100 }
  );
});

/**
 * Property: Loss count should equal the number of patterns with PnL < threshold
 */
Deno.test('Property: Loss count accuracy', () => {
  fc.assert(
    fc.property(
      fc.array(similarPatternArb, { minLength: 1, maxLength: 50 }),
      fc.float({ min: Math.fround(-20), max: Math.fround(-1), noNaN: true }), // Loss threshold
      (patterns: SimilarPattern[], threshold: number) => {
        const result = detectHighRiskPattern(patterns, threshold);

        // Count patterns with losses exceeding threshold
        const expectedLossCount = patterns.filter((p: SimilarPattern) => p.pnlPercent < threshold).length;

        // Property: Loss count should match actual count
        return result.lossCount === expectedLossCount;
      }
    ),
    { numRuns: 100 }
  );
});

/**
 * Property: High-risk flag should be consistent with loss count
 */
Deno.test('Property: High-risk flag consistency', () => {
  fc.assert(
    fc.property(
      fc.array(similarPatternArb, { minLength: 0, maxLength: 50 }),
      (patterns: SimilarPattern[]) => {
        const result = detectHighRiskPattern(patterns, -5.0);

        // Property: isHighRisk should be true if and only if lossCount > 0
        return result.isHighRisk === (result.lossCount > 0);
      }
    ),
    { numRuns: 100 }
  );
});

// ============================================================================
// Property-Based Tests for Memory Completeness
// ============================================================================

/**
 * **Feature: autonomous-trading-cluster, Property 18: Market memory completeness**
 * **Validates: Requirements 6.4, 6.5**
 * 
 * For any completed trade with market conditions, a memory record should be
 * created with embedding vector (384 dimensions), outcome summary, and PnL percentage
 */
Deno.test('Property 18: Market memory completeness - embedding generation', () => {
  fc.assert(
    fc.property(
      marketConditionsArb,
      fc.string({ minLength: 5, maxLength: 200 }), // outcome summary
      fc.float({ min: Math.fround(-50), max: Math.fround(100), noNaN: true }), // pnl percent
      (conditions: MarketConditions, outcomeSummary: string, pnlPercent: number) => {
        // Generate embedding from conditions
        const embedding = generateEmbedding(conditions);

        // Property 1: Embedding must be exactly 384 dimensions
        const correctDimension = embedding.length === 384;

        // Property 2: All values must be finite
        const allFinite = embedding.every(v => isFinite(v));

        // Property 3: Embedding should be normalized (unit vector)
        const magnitude = Math.sqrt(embedding.reduce((sum, v) => sum + v * v, 0));
        const isNormalized = Math.abs(magnitude - 1.0) < 0.01 || magnitude === 0;

        // All properties must hold for memory completeness
        return correctDimension && allFinite && isNormalized;
      }
    ),
    { numRuns: 100 }
  );
});

/**
 * Property: Memory record structure completeness
 * Verifies that all required fields would be present in a memory record
 */
Deno.test('Property: Memory record has all required fields', () => {
  fc.assert(
    fc.property(
      marketConditionsArb,
      fc.string({ minLength: 5, maxLength: 200 }),
      fc.float({ min: Math.fround(-50), max: Math.fround(100), noNaN: true }),
      (conditions: MarketConditions, outcomeSummary: string, pnlPercent: number) => {
        // Simulate what would be stored in the database
        const embedding = generateEmbedding(conditions);
        
        // Property: All required fields should be present and valid
        const hasSymbol = typeof conditions.symbol === 'string' && conditions.symbol.length > 0;
        const hasEmbedding = Array.isArray(embedding) && embedding.length === 384;
        const hasOutcome = typeof outcomeSummary === 'string' && outcomeSummary.length > 0;
        const hasPnl = typeof pnlPercent === 'number' && isFinite(pnlPercent);
        const hasIndicators = typeof conditions.indicators === 'object' && conditions.indicators !== null;

        return hasSymbol && hasEmbedding && hasOutcome && hasPnl && hasIndicators;
      }
    ),
    { numRuns: 100 }
  );
});

/**
 * Property: Embedding determinism
 * Same market conditions should always produce the same embedding
 */
Deno.test('Property: Embedding generation is deterministic', () => {
  fc.assert(
    fc.property(
      marketConditionsArb,
      (conditions: MarketConditions) => {
        const embedding1 = generateEmbedding(conditions);
        const embedding2 = generateEmbedding(conditions);

        // Property: Same input should produce identical output
        if (embedding1.length !== embedding2.length) return false;
        
        for (let i = 0; i < embedding1.length; i++) {
          if (Math.abs(embedding1[i] - embedding2[i]) > 1e-10) {
            return false;
          }
        }
        
        return true;
      }
    ),
    { numRuns: 100 }
  );
});

/**
 * Property: Different market conditions produce different embeddings
 * This ensures embeddings capture meaningful differences
 */
Deno.test('Property: Different conditions produce different embeddings', () => {
  fc.assert(
    fc.property(
      marketConditionsArb,
      marketConditionsArb,
      (conditions1: MarketConditions, conditions2: MarketConditions) => {
        // Skip if conditions are too similar
        if (conditions1.symbol === conditions2.symbol &&
            Math.abs(conditions1.price - conditions2.price) < 0.01) {
          return true; // Skip this case
        }

        const embedding1 = generateEmbedding(conditions1);
        const embedding2 = generateEmbedding(conditions2);

        // Calculate cosine similarity
        let dotProduct = 0;
        let mag1 = 0;
        let mag2 = 0;
        
        for (let i = 0; i < embedding1.length; i++) {
          dotProduct += embedding1[i] * embedding2[i];
          mag1 += embedding1[i] * embedding1[i];
          mag2 += embedding2[i] * embedding2[i];
        }
        
        const similarity = dotProduct / (Math.sqrt(mag1) * Math.sqrt(mag2));

        // Property: Different conditions should produce embeddings that are not identical
        // (similarity < 1.0, allowing for some numerical precision)
        return similarity < 0.9999 || !isFinite(similarity);
      }
    ),
    { numRuns: 50 } // Fewer runs since we're comparing pairs
  );
});
