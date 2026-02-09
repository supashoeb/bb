/**
 * Risk Manager Agent Tests
 * 
 * Property-based tests for Risk Manager Agent
 * Uses fast-check for property-based testing
 */

import { assertEquals, assertExists } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { describe, it } from 'https://deno.land/std@0.208.0/testing/bdd.ts';
import fc from 'https://cdn.skypack.dev/fast-check@3.13.2';
import { RiskManagerAgent } from './risk-manager-agent.ts';
import { OHLCV } from './types.ts';
import { calculateATR } from './technical-indicators.ts';

// Mock Supabase client for testing
const mockSupabaseUrl = 'https://test.supabase.co';
const mockSupabaseKey = 'test-key';

// Helper to create mock OHLCV candles
function createMockCandles(count: number, basePrice: number = 100): OHLCV[] {
  const candles: OHLCV[] = [];
  for (let i = 0; i < count; i++) {
    const open = basePrice + Math.random() * 10 - 5;
    const close = basePrice + Math.random() * 10 - 5;
    const high = Math.max(open, close) + Math.random() * 2;
    const low = Math.min(open, close) - Math.random() * 2;
    candles.push({
      timestamp: Date.now() - (count - i) * 60000,
      open,
      high,
      low,
      close,
      volume: 1000 + Math.random() * 1000,
    });
  }
  return candles;
}

// Mock Binance client
class MockBinanceClient {
  constructor(private balance: number) {}

  async getAccountInfo() {
    return {
      availableBalance: this.balance.toString(),
      feeTier: 0,
      canTrade: true,
      canDeposit: true,
      canWithdraw: true,
      updateTime: Date.now(),
      totalInitialMargin: '0',
      totalMaintMargin: '0',
      totalWalletBalance: this.balance.toString(),
      totalUnrealizedProfit: '0',
      totalMarginBalance: this.balance.toString(),
      totalPositionInitialMargin: '0',
      totalOpenOrderInitialMargin: '0',
      totalCrossWalletBalance: this.balance.toString(),
      totalCrossUnPnl: '0',
      maxWithdrawAmount: this.balance.toString(),
      assets: [],
      positions: [],
    };
  }
}

describe('RiskManagerAgent', () => {
  describe('Unit Tests', () => {
    it('should create agent with correct name', () => {
      const agent = new RiskManagerAgent(mockSupabaseUrl, mockSupabaseKey);
      assertEquals(agent.getName(), 'RiskManager');
    });

    it('should have correct risk parameters', () => {
      const agent = new RiskManagerAgent(mockSupabaseUrl, mockSupabaseKey);
      const params = agent.getRiskParameters();
      assertEquals(params.riskPercent, 0.02);
      assertEquals(params.minNotional, 5.10);
      assertEquals(params.maxLeverage, 10);
      assertEquals(params.stopLossAtrMultiplier, 2.5);
      assertEquals(params.atrPeriod, 14);
    });

    it('should calculate position size correctly', () => {
      const agent = new RiskManagerAgent(mockSupabaseUrl, mockSupabaseKey);
      const balance = 1000;
      const price = 100;
      const atr = 2;
      
      const positionSize = agent.calculatePositionSize(balance, price, atr);
      
      // Risk amount = 1000 * 0.02 = 20
      // Stop loss distance = 2.5 * 2 = 5
      // Position size = 20 / 5 = 4
      assertEquals(positionSize, 4);
    });

    it('should calculate stop-loss for LONG position', () => {
      const agent = new RiskManagerAgent(mockSupabaseUrl, mockSupabaseKey);
      const entry = 100;
      const atr = 2;
      
      const stopLoss = agent.calculateStopLoss(entry, atr, 'LONG');
      
      // Stop loss = 100 - (2.5 * 2) = 95
      assertEquals(stopLoss, 95);
    });

    it('should calculate stop-loss for SHORT position', () => {
      const agent = new RiskManagerAgent(mockSupabaseUrl, mockSupabaseKey);
      const entry = 100;
      const atr = 2;
      
      const stopLoss = agent.calculateStopLoss(entry, atr, 'SHORT');
      
      // Stop loss = 100 + (2.5 * 2) = 105
      assertEquals(stopLoss, 105);
    });

    it('should validate constraints correctly', () => {
      const agent = new RiskManagerAgent(mockSupabaseUrl, mockSupabaseKey);
      
      assertEquals(agent.validateConstraints(10, 5), true);
      assertEquals(agent.validateConstraints(5, 5), false); // Below min notional
      assertEquals(agent.validateConstraints(10, 11), false); // Above max leverage
      assertEquals(agent.validateConstraints(5, 11), false); // Both violations
    });
  });

  describe('Property-Based Tests', () => {
    /**
     * **Feature: autonomous-trading-cluster, Property 9: Position size scales with balance**
     * **Validates: Requirements 4.1**
     * 
     * For any two account balances where one is larger, the larger balance should 
     * produce a larger position size (all else equal).
     */
    it('Property 9: Position size scales with balance', () => {
      fc.assert(
        fc.property(
          fc.record({
            balance1: fc.double({ min: 100, max: 10000, noNaN: true }),
            balance2: fc.double({ min: 100, max: 10000, noNaN: true }),
            price: fc.double({ min: 0.01, max: 100000, noNaN: true }),
            atr: fc.double({ min: 0.001, max: 1000, noNaN: true }),
          }),
          (params: { balance1: number; balance2: number; price: number; atr: number }) => {
            const agent = new RiskManagerAgent(mockSupabaseUrl, mockSupabaseKey);
            
            const positionSize1 = agent.calculatePositionSize(
              params.balance1,
              params.price,
              params.atr
            );
            const positionSize2 = agent.calculatePositionSize(
              params.balance2,
              params.price,
              params.atr
            );

            // If balance1 > balance2, then positionSize1 > positionSize2
            if (params.balance1 > params.balance2) {
              return positionSize1 > positionSize2;
            } else if (params.balance1 < params.balance2) {
              return positionSize1 < positionSize2;
            } else {
              return positionSize1 === positionSize2;
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Feature: autonomous-trading-cluster, Property 10: Minimum notional enforcement**
     * **Validates: Requirements 4.2**
     * 
     * For any calculated position, the notional value (price × quantity) should be 
     * at least $5.10.
     */
    it('Property 10: Minimum notional enforcement', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            balance: fc.double({ min: 100, max: 100000, noNaN: true }),
            price: fc.double({ min: 0.01, max: 100000, noNaN: true }),
            side: fc.constantFrom('LONG' as const, 'SHORT' as const),
          }),
          async (params: { balance: number; price: number; side: 'LONG' | 'SHORT' }) => {
            const agent = new RiskManagerAgent(mockSupabaseUrl, mockSupabaseKey);
            const candles = createMockCandles(50, params.price);
            const binanceClient = new MockBinanceClient(params.balance);

            const result = await agent.analyze('BTCUSDT', {
              side: params.side,
              price: params.price,
              candles,
              binanceClient,
            });

            // If approved, notional value must be >= 5.10
            if (result.decision === 'APPROVE') {
              return result.notionalValue >= 5.10;
            }
            
            // If vetoed due to notional, it should be < 5.10
            if (result.reason?.includes('Notional value') && result.reason?.includes('below minimum')) {
              return result.notionalValue < 5.10;
            }

            // Other veto reasons are acceptable
            return true;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Feature: autonomous-trading-cluster, Property 11: Maximum leverage enforcement**
     * **Validates: Requirements 4.3**
     * 
     * For any calculated position, the leverage should not exceed 10x.
     */
    it('Property 11: Maximum leverage enforcement', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            balance: fc.double({ min: 100, max: 100000, noNaN: true }),
            price: fc.double({ min: 0.01, max: 100000, noNaN: true }),
            side: fc.constantFrom('LONG' as const, 'SHORT' as const),
          }),
          async (params: { balance: number; price: number; side: 'LONG' | 'SHORT' }) => {
            const agent = new RiskManagerAgent(mockSupabaseUrl, mockSupabaseKey);
            const candles = createMockCandles(50, params.price);
            const binanceClient = new MockBinanceClient(params.balance);

            const result = await agent.analyze('BTCUSDT', {
              side: params.side,
              price: params.price,
              candles,
              binanceClient,
            });

            // If approved, leverage must be <= 10
            if (result.decision === 'APPROVE') {
              return result.leverage <= 10;
            }
            
            // If vetoed, check if it's due to leverage
            if (result.reason?.includes('Leverage') && result.reason?.includes('exceeds maximum')) {
              // The calculated leverage should be > 10
              // We need to recalculate to verify
              const riskParams = agent.getRiskParameters();
              const atr = calculateATR(candles, riskParams.atrPeriod);
              const stopLossDistance = riskParams.stopLossAtrMultiplier * atr;
              const riskAmount = params.balance * riskParams.riskPercent;
              const positionSize = riskAmount / stopLossDistance;
              const notionalValue = positionSize * params.price;
              const leverage = Math.ceil(notionalValue / params.balance);
              
              return leverage > 10;
            }

            // Other veto reasons are acceptable (e.g., min notional)
            return true;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Feature: autonomous-trading-cluster, Property 12: Stop-loss distance formula**
     * **Validates: Requirements 4.4**
     * 
     * For any position with entry price and ATR, the stop-loss distance should 
     * equal 2.5 × ATR.
     */
    it('Property 12: Stop-loss distance formula', () => {
      fc.assert(
        fc.property(
          fc.record({
            entry: fc.double({ min: 0.01, max: 100000, noNaN: true }),
            atr: fc.double({ min: 0.001, max: 1000, noNaN: true }),
            side: fc.constantFrom('LONG' as const, 'SHORT' as const),
          }),
          (params: { entry: number; atr: number; side: 'LONG' | 'SHORT' }) => {
            const agent = new RiskManagerAgent(mockSupabaseUrl, mockSupabaseKey);
            
            const stopLoss = agent.calculateStopLoss(params.entry, params.atr, params.side);
            const expectedDistance = 2.5 * params.atr;
            const actualDistance = Math.abs(params.entry - stopLoss);

            // Allow small floating point error
            const epsilon = 0.0001;
            return Math.abs(actualDistance - expectedDistance) < epsilon;
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Feature: autonomous-trading-cluster, Property 13: Risk Manager VETO on constraint violations**
     * **Validates: Requirements 4.5**
     * 
     * For any position parameters that violate risk constraints (min notional, max leverage), 
     * the Risk Manager should return a VETO decision.
     */
    it('Property 13: Risk Manager VETO on constraint violations', () => {
      fc.assert(
        fc.property(
          fc.record({
            notionalValue: fc.double({ min: 0, max: 20, noNaN: true }),
            leverage: fc.integer({ min: 1, max: 20 }),
          }),
          (params: { notionalValue: number; leverage: number }) => {
            const agent = new RiskManagerAgent(mockSupabaseUrl, mockSupabaseKey);
            
            const isValid = agent.validateConstraints(params.notionalValue, params.leverage);
            const hasViolation = params.notionalValue < 5.10 || params.leverage > 10;

            // If there's a violation, validation should fail
            // If there's no violation, validation should pass
            return hasViolation ? !isValid : isValid;
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
