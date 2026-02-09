/**
 * Analyst Agent
 * 
 * Performs multi-timeframe technical analysis and generates conviction scores
 * 
 * Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 12.2
 */

import { BaseAgent } from './base-agent.ts';
import { AnalysisResult, OHLCV, Indicators } from './types.ts';
import { BinanceClient } from './binance-client.ts';
import { calculateAllIndicators } from './technical-indicators.ts';

export type Timeframe = '15m' | '1h' | '4h';

/**
 * Analyst Agent - Performs multi-timeframe technical analysis
 * 
 * Requirements:
 * - 3.1: Calculate indicators across 15m, 1h, 4h timeframes
 * - 3.2: Compute VWAP, Squeeze Momentum, ADX, EMA 200
 * - 3.3: Generate conviction score 0-100
 * - 3.4: Weight multi-timeframe alignment
 * - 3.5: VETO if conviction < 60
 * - 12.2: Inherit from BaseAgent
 */
export class AnalystAgent extends BaseAgent {
  private binanceClient: BinanceClient;
  
  // Timeframe weights for conviction score calculation
  private readonly timeframeWeights: Record<Timeframe, number> = {
    '15m': 0.2,
    '1h': 0.3,
    '4h': 0.5,
  };

  // Conviction threshold for approval
  private readonly convictionThreshold = 60;

  constructor(
    supabaseUrl: string,
    supabaseKey: string,
    binanceClient: BinanceClient
  ) {
    super('Analyst', supabaseUrl, supabaseKey);
    this.binanceClient = binanceClient;
  }

  /**
   * Analyze a trading opportunity using multi-timeframe technical analysis
   * 
   * @param symbol - Trading pair symbol (e.g., 'BTCUSDT')
   * @param context - Additional context (unused for now)
   * @returns AnalysisResult with conviction score and recommendation
   */
  async analyze(symbol: string, context?: Record<string, any>): Promise<AnalysisResult> {
    this.logger.info(`Analyzing ${symbol} with multi-timeframe analysis`);

    try {
      // Fetch OHLCV data for all timeframes
      const indicatorsMap = await this.fetchMultiTimeframeData(symbol);

      // Generate conviction score
      const convictionScore = this.generateConvictionScore(indicatorsMap);

      // Determine recommendation based on indicators
      const recommendation = this.determineRecommendation(indicatorsMap);

      // Check if conviction meets threshold
      if (convictionScore < this.convictionThreshold) {
        return {
          decision: 'VETO',
          reason: `Conviction score ${convictionScore.toFixed(2)} below threshold ${this.convictionThreshold}`,
          convictionScore,
          indicators: indicatorsMap,
          recommendation: 'NONE',
          metadata: {
            convictionScore,
            threshold: this.convictionThreshold,
            indicators: Object.fromEntries(indicatorsMap),
          },
        };
      }

      // Approve with high conviction
      return {
        decision: 'APPROVE',
        reason: `High conviction score: ${convictionScore.toFixed(2)}`,
        convictionScore,
        indicators: indicatorsMap,
        recommendation,
        metadata: {
          convictionScore,
          threshold: this.convictionThreshold,
          recommendation,
          indicators: Object.fromEntries(indicatorsMap),
        },
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Analysis failed for ${symbol}`, error);

      return {
        decision: 'VETO',
        reason: `Analysis error: ${errorMessage}`,
        convictionScore: 0,
        indicators: new Map(),
        recommendation: 'NONE',
        metadata: {
          error: errorMessage,
        },
      };
    }
  }

  /**
   * Fetch OHLCV data and calculate indicators for all timeframes
   * 
   * Requirements: 3.1, 3.2
   * 
   * @param symbol - Trading pair symbol
   * @returns Map of timeframe to indicators
   */
  private async fetchMultiTimeframeData(symbol: string): Promise<Map<string, Indicators>> {
    const timeframes: Timeframe[] = ['15m', '1h', '4h'];
    const indicatorsMap = new Map<string, Indicators>();

    // Fetch data for each timeframe in parallel
    const promises = timeframes.map(async (timeframe) => {
      // Fetch enough candles for indicator calculations
      // EMA 200 needs 200 candles, ADX needs ~28, so fetch 250 to be safe
      const klines = await this.binanceClient.getKlines(symbol, timeframe, 250);

      // Convert klines to OHLCV format
      const ohlcv: OHLCV[] = klines.map(k => ({
        timestamp: k.openTime,
        open: parseFloat(k.open),
        high: parseFloat(k.high),
        low: parseFloat(k.low),
        close: parseFloat(k.close),
        volume: parseFloat(k.volume),
      }));

      // Calculate all indicators for this timeframe
      const indicators = calculateAllIndicators(ohlcv);

      return { timeframe, indicators };
    });

    const results = await Promise.all(promises);

    // Build the map
    for (const { timeframe, indicators } of results) {
      indicatorsMap.set(timeframe, indicators);
    }

    this.logger.info(`Calculated indicators for ${symbol}`, {
      timeframes: Array.from(indicatorsMap.keys()),
    });

    return indicatorsMap;
  }

  /**
   * Generate conviction score based on multi-timeframe analysis
   * 
   * Requirements: 3.3, 3.4
   * 
   * Score calculation:
   * - Each timeframe gets a signal score (0-100)
   * - Weighted average: 15m=0.2, 1h=0.3, 4h=0.5
   * - Multi-timeframe alignment increases score
   * 
   * @param indicatorsMap - Map of timeframe to indicators
   * @returns Conviction score (0-100)
   */
  generateConvictionScore(indicatorsMap: Map<string, Indicators>): number {
    const timeframes: Timeframe[] = ['15m', '1h', '4h'];
    const signals: Record<Timeframe, number> = {
      '15m': 0,
      '1h': 0,
      '4h': 0,
    };

    // Calculate signal strength for each timeframe
    for (const timeframe of timeframes) {
      const indicators = indicatorsMap.get(timeframe);
      if (!indicators) continue;

      signals[timeframe] = this.calculateTimeframeSignal(indicators);
    }

    // Calculate weighted average
    let weightedScore = 0;
    for (const timeframe of timeframes) {
      weightedScore += signals[timeframe] * this.timeframeWeights[timeframe];
    }

    // Check for multi-timeframe alignment bonus
    const alignmentBonus = this.calculateAlignmentBonus(signals);
    
    // Final score with alignment bonus
    const finalScore = Math.min(100, weightedScore + alignmentBonus);

    this.logger.info('Conviction score calculated', {
      signals,
      weightedScore,
      alignmentBonus,
      finalScore,
    });

    return finalScore;
  }

  /**
   * Calculate signal strength for a single timeframe
   * 
   * Signal components:
   * - ADX > 25: Strong trend (30 points)
   * - Squeeze Momentum: Direction and strength (30 points)
   * - Price vs EMA 200: Trend direction (20 points)
   * - VWAP: Price position (20 points)
   * 
   * @param indicators - Indicators for the timeframe
   * @returns Signal score (0-100)
   */
  private calculateTimeframeSignal(indicators: Indicators): number {
    let score = 0;

    // ADX component (0-30 points)
    // ADX > 25 indicates strong trend
    if (indicators.adx >= 25) {
      score += 30;
    } else {
      // Partial credit for weaker trends
      score += (indicators.adx / 25) * 30;
    }

    // Squeeze Momentum component (0-30 points)
    // Positive momentum = bullish, negative = bearish
    // Normalize to 0-30 range
    const momentumScore = Math.min(30, Math.abs(indicators.squeezeMomentum) * 3);
    score += momentumScore;

    // EMA 200 component (0-20 points)
    // This is a placeholder - in real implementation, we'd compare current price to EMA
    // For now, just give partial credit
    score += 10;

    // VWAP component (0-20 points)
    // This is a placeholder - in real implementation, we'd compare current price to VWAP
    // For now, just give partial credit
    score += 10;

    return Math.min(100, score);
  }

  /**
   * Calculate alignment bonus for multi-timeframe agreement
   * 
   * Requirements: 3.4
   * 
   * When signals align across timeframes, add bonus points
   * 
   * @param signals - Signal scores for each timeframe
   * @returns Alignment bonus (0-15 points)
   */
  private calculateAlignmentBonus(signals: Record<Timeframe, number>): number {
    const scores = Object.values(signals);
    
    // Calculate standard deviation of signals
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const variance = scores.reduce((sum, score) => sum + Math.pow(score - mean, 2), 0) / scores.length;
    const stdDev = Math.sqrt(variance);

    // Lower standard deviation = better alignment
    // Max bonus of 15 points when stdDev is 0
    // No bonus when stdDev > 30
    const alignmentBonus = Math.max(0, 15 - (stdDev / 2));

    return alignmentBonus;
  }

  /**
   * Determine trade recommendation based on indicators
   * 
   * @param indicatorsMap - Map of timeframe to indicators
   * @returns Trade recommendation (LONG, SHORT, or NONE)
   */
  private determineRecommendation(indicatorsMap: Map<string, Indicators>): 'LONG' | 'SHORT' | 'NONE' {
    // Use 4h timeframe as primary (highest weight)
    const indicators4h = indicatorsMap.get('4h');
    if (!indicators4h) return 'NONE';

    // Simple recommendation based on squeeze momentum
    // Positive momentum = LONG, negative = SHORT
    if (indicators4h.squeezeMomentum > 0) {
      return 'LONG';
    } else if (indicators4h.squeezeMomentum < 0) {
      return 'SHORT';
    }

    return 'NONE';
  }
}
