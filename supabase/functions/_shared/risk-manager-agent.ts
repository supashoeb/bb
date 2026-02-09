/**
 * Risk Manager Agent
 * 
 * Calculates position sizing and validates risk constraints
 * - Position sizing based on account balance and risk percent (2%)
 * - Enforces minimum notional value ($5.10)
 * - Enforces maximum leverage (10x)
 * - Calculates stop-loss using 2.5 × ATR
 * 
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 12.2
 */

import { BaseAgent } from './base-agent.ts';
import { RiskResult, OHLCV } from './types.ts';
import { BinanceClient } from './binance-client.ts';
import { calculateATR } from './technical-indicators.ts';

export interface RiskManagerContext {
  side: 'LONG' | 'SHORT';
  price: number;
  candles: OHLCV[];
  binanceClient: BinanceClient;
}

export class RiskManagerAgent extends BaseAgent {
  // Risk parameters from requirements
  private readonly RISK_PERCENT = 0.02; // 2% risk per trade (Requirement 4.1)
  private readonly MIN_NOTIONAL = 5.10; // Minimum notional value (Requirement 4.2)
  private readonly MAX_LEVERAGE = 10; // Maximum leverage (Requirement 4.3)
  private readonly STOP_LOSS_ATR_MULTIPLIER = 2.5; // Stop-loss distance (Requirement 4.4)
  private readonly ATR_PERIOD = 14; // Standard ATR period

  constructor(supabaseUrl: string, supabaseKey: string) {
    super('RiskManager', supabaseUrl, supabaseKey);
  }

  /**
   * Analyze a trading opportunity and calculate risk parameters
   * 
   * @param symbol - The trading pair symbol
   * @param context - Risk manager context with side, price, candles, and Binance client
   * @returns RiskResult with position sizing and risk parameters
   */
  async analyze(symbol: string, context?: Record<string, any>): Promise<RiskResult> {
    if (!context) {
      return this.createVetoResult('Missing context for risk analysis');
    }

    const { side, price, candles, binanceClient } = context as RiskManagerContext;

    if (!side || !price || !candles || !binanceClient) {
      return this.createVetoResult('Incomplete context: missing side, price, candles, or binanceClient');
    }

    try {
      // Get account balance
      const accountInfo = await binanceClient.getAccountInfo();
      const balance = parseFloat(accountInfo.availableBalance);

      if (balance <= 0) {
        return this.createVetoResult('Insufficient account balance');
      }

      // Calculate ATR for volatility measurement (Requirement 4.4)
      const atr = calculateATR(candles, this.ATR_PERIOD);

      // Calculate stop-loss distance (Requirement 4.4)
      const stopLossDistance = this.STOP_LOSS_ATR_MULTIPLIER * atr;
      const stopLoss = side === 'LONG' 
        ? price - stopLossDistance 
        : price + stopLossDistance;

      // Calculate position size (Requirement 4.1)
      const riskAmount = balance * this.RISK_PERCENT;
      const positionSize = riskAmount / stopLossDistance;

      // Calculate notional value
      const notionalValue = positionSize * price;

      // Validate minimum notional (Requirement 4.2)
      if (notionalValue < this.MIN_NOTIONAL) {
        return this.createVetoResult(
          `Notional value ${notionalValue.toFixed(2)} below minimum ${this.MIN_NOTIONAL}`,
          { notionalValue, minNotional: this.MIN_NOTIONAL }
        );
      }

      // Calculate leverage
      const leverage = Math.ceil(notionalValue / balance);

      // Validate maximum leverage (Requirement 4.3)
      if (leverage > this.MAX_LEVERAGE) {
        return this.createVetoResult(
          `Leverage ${leverage}x exceeds maximum ${this.MAX_LEVERAGE}x`,
          { leverage, maxLeverage: this.MAX_LEVERAGE }
        );
      }

      // All constraints passed - approve the trade
      return {
        decision: 'APPROVE',
        reason: `Risk parameters validated: ${positionSize.toFixed(4)} units at ${leverage}x leverage`,
        positionSize,
        leverage,
        stopLoss,
        notionalValue,
        metadata: {
          balance,
          atr,
          stopLossDistance,
          riskAmount,
          riskPercent: this.RISK_PERCENT,
        },
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Risk analysis failed for ${symbol}`, error, { symbol, context });
      return this.createVetoResult(`Risk analysis error: ${errorMessage}`);
    }
  }

  /**
   * Calculate position size based on account balance and risk parameters
   * 
   * Position Size = (Balance × Risk%) / Stop Loss Distance
   * 
   * @param balance - Account balance
   * @param price - Entry price
   * @param atr - Average True Range
   * @returns Position size in base asset units
   */
  calculatePositionSize(balance: number, price: number, atr: number): number {
    const stopLossDistance = this.STOP_LOSS_ATR_MULTIPLIER * atr;
    const riskAmount = balance * this.RISK_PERCENT;
    return riskAmount / stopLossDistance;
  }

  /**
   * Calculate stop-loss price
   * 
   * Stop Loss = Entry ± (2.5 × ATR)
   * 
   * @param entry - Entry price
   * @param atr - Average True Range
   * @param side - Trade side (LONG or SHORT)
   * @returns Stop-loss price
   */
  calculateStopLoss(entry: number, atr: number, side: 'LONG' | 'SHORT'): number {
    const stopLossDistance = this.STOP_LOSS_ATR_MULTIPLIER * atr;
    return side === 'LONG' ? entry - stopLossDistance : entry + stopLossDistance;
  }

  /**
   * Validate risk constraints
   * 
   * @param notionalValue - Position notional value
   * @param leverage - Position leverage
   * @returns True if all constraints are met
   */
  validateConstraints(notionalValue: number, leverage: number): boolean {
    return notionalValue >= this.MIN_NOTIONAL && leverage <= this.MAX_LEVERAGE;
  }

  /**
   * Create a VETO result with reason
   */
  private createVetoResult(reason: string, metadata?: Record<string, any>): RiskResult {
    return {
      decision: 'VETO',
      reason,
      positionSize: 0,
      leverage: 0,
      stopLoss: 0,
      notionalValue: 0,
      metadata,
    };
  }

  /**
   * Get risk parameters (for testing/debugging)
   */
  getRiskParameters() {
    return {
      riskPercent: this.RISK_PERCENT,
      minNotional: this.MIN_NOTIONAL,
      maxLeverage: this.MAX_LEVERAGE,
      stopLossAtrMultiplier: this.STOP_LOSS_ATR_MULTIPLIER,
      atrPeriod: this.ATR_PERIOD,
    };
  }
}
