/**
 * Orchestrator - Coordinates agent decisions and executes trades
 * 
 * Requirements:
 * - 5.1: Query all agents sequentially (Researcher, Analyst, Risk Manager)
 * - 5.2: Abort trade if any agent returns VETO
 * - 5.3: Execute trade via Binance API when all agents approve
 * - 5.4: Use Isolated Margin flag for all trades
 * - 5.5: Persist trade record to database
 * - 6.1, 6.2, 6.3: Query market memory before execution
 */

import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { Logger, createLogger } from './logging.ts';
import { BinanceClient } from './binance-client.ts';
import { ResearcherAgent } from './researcher-agent.ts';
import { AnalystAgent } from './analyst-agent.ts';
import { RiskManagerAgent } from './risk-manager-agent.ts';
import { queryMarketMemory, createMemoryRecord } from './market-memory.ts';
import type {
  TradeDecision,
  TradeParams,
  Trade,
  ResearchResult,
  AnalysisResult,
  RiskResult,
  MarketConditions,
  OHLCV,
} from './types.ts';

export class Orchestrator {
  private logger: Logger;
  private supabase: SupabaseClient;
  private binanceClient: BinanceClient;
  private researcherAgent: ResearcherAgent;
  private analystAgent: AnalystAgent;
  private riskManagerAgent: RiskManagerAgent;

  constructor(
    supabaseUrl: string,
    supabaseKey: string,
    binanceClient: BinanceClient,
    researcherAgent: ResearcherAgent,
    analystAgent: AnalystAgent,
    riskManagerAgent: RiskManagerAgent
  ) {
    this.logger = createLogger('orchestrator');
    this.supabase = createClient(supabaseUrl, supabaseKey);
    this.binanceClient = binanceClient;
    this.researcherAgent = researcherAgent;
    this.analystAgent = analystAgent;
    this.riskManagerAgent = riskManagerAgent;
  }

  /**
   * Evaluate a trading opportunity through agent consensus
   * 
   * Requirements: 5.1, 5.2
   * 
   * @param symbol - Trading pair symbol (e.g., 'BTCUSDT')
   * @param context - Additional context for agents
   * @returns TradeDecision with execution parameters or rejection reasons
   */
  async evaluateOpportunity(
    symbol: string,
    context?: Record<string, any>
  ): Promise<TradeDecision> {
    this.logger.info(`Evaluating opportunity for ${symbol}`, { symbol });

    const rejectionReasons: string[] = [];
    const agentResults: {
      researcher?: ResearchResult;
      analyst?: AnalysisResult;
      riskManager?: RiskResult;
    } = {};

    try {
      // Step 1: Query Researcher Agent
      this.logger.info(`Querying Researcher Agent for ${symbol}`);
      const researchResult = await this.researcherAgent.decide(symbol, context);
      agentResults.researcher = researchResult as ResearchResult;

      if (researchResult.decision === 'VETO') {
        rejectionReasons.push(`Researcher: ${researchResult.reason}`);
        await this.logRejection(symbol, 'Researcher', researchResult.reason || 'Unknown reason');
        
        return {
          shouldExecute: false,
          rejectionReasons,
          agentResults,
        };
      }

      // Step 2: Query Analyst Agent
      this.logger.info(`Querying Analyst Agent for ${symbol}`);
      const analysisResult = await this.analystAgent.decide(symbol, context);
      agentResults.analyst = analysisResult as AnalysisResult;

      if (analysisResult.decision === 'VETO') {
        rejectionReasons.push(`Analyst: ${analysisResult.reason}`);
        await this.logRejection(symbol, 'Analyst', analysisResult.reason || 'Unknown reason');
        
        return {
          shouldExecute: false,
          rejectionReasons,
          agentResults,
        };
      }

      // Get price and candles for Risk Manager
      const ticker = await this.binanceClient.get24hrTicker(symbol);
      const price = parseFloat(ticker.lastPrice);
      const klines = await this.binanceClient.getKlines(symbol, '1h', 100);
      const candles: OHLCV[] = klines.map(k => ({
        timestamp: k.openTime,
        open: parseFloat(k.open),
        high: parseFloat(k.high),
        low: parseFloat(k.low),
        close: parseFloat(k.close),
        volume: parseFloat(k.volume),
      }));

      // Step 3: Query Risk Manager Agent
      this.logger.info(`Querying Risk Manager Agent for ${symbol}`);
      const riskResult = await this.riskManagerAgent.decide(symbol, {
        side: agentResults.analyst.recommendation,
        price,
        candles,
        binanceClient: this.binanceClient,
      });
      agentResults.riskManager = riskResult as RiskResult;

      if (riskResult.decision === 'VETO') {
        rejectionReasons.push(`Risk Manager: ${riskResult.reason}`);
        await this.logRejection(symbol, 'Risk Manager', riskResult.reason || 'Unknown reason');
        
        return {
          shouldExecute: false,
          rejectionReasons,
          agentResults,
        };
      }

      // All agents approved - prepare trade parameters
      // Handle case where analyst returns 'NONE' recommendation
      if (agentResults.analyst.recommendation === 'NONE') {
        rejectionReasons.push('Analyst: No clear trade direction');
        await this.logRejection(symbol, 'Analyst', 'No clear trade direction');
        
        return {
          shouldExecute: false,
          rejectionReasons,
          agentResults,
        };
      }

      const tradeParams: TradeParams = {
        symbol,
        side: agentResults.analyst.recommendation,
        quantity: agentResults.riskManager.positionSize,
        leverage: agentResults.riskManager.leverage,
        stopLoss: agentResults.riskManager.stopLoss,
        takeProfit: agentResults.riskManager.takeProfit,
        convictionScore: agentResults.analyst.convictionScore,
        isolated: true, // Requirement 5.4: Always use isolated margin
      };

      this.logger.info(`All agents approved ${symbol}`, {
        symbol,
        tradeParams,
      });

      return {
        shouldExecute: true,
        tradeParams,
        agentResults,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Evaluation failed for ${symbol}`, error, { symbol });
      
      rejectionReasons.push(`Orchestrator error: ${errorMessage}`);
      await this.logRejection(symbol, 'Orchestrator', errorMessage);

      return {
        shouldExecute: false,
        rejectionReasons,
        agentResults,
      };
    }
  }

  /**
   * Execute consensus evaluation and trade if approved
   * Integrates market memory into decision flow
   * 
   * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2, 6.3
   * 
   * @param symbol - Trading pair symbol
   * @param context - Additional context for agents
   * @returns Executed trade or null if rejected
   */
  async executeConsensus(
    symbol: string,
    context?: Record<string, any>
  ): Promise<Trade | null> {
    this.logger.info(`Starting consensus evaluation for ${symbol}`, { symbol });

    // Evaluate opportunity through agent consensus
    const decision = await this.evaluateOpportunity(symbol, context);

    if (!decision.shouldExecute || !decision.tradeParams) {
      this.logger.info(`Trade rejected for ${symbol}`, {
        symbol,
        reasons: decision.rejectionReasons,
      });
      return null;
    }

    // Query market memory before execution (Requirements 6.1, 6.2, 6.3)
    try {
      const marketConditions: MarketConditions = {
        symbol,
        indicators: Object.fromEntries(decision.agentResults.analyst!.indicators),
        price: parseFloat((await this.binanceClient.get24hrTicker(symbol)).lastPrice),
        volume: parseFloat((await this.binanceClient.get24hrTicker(symbol)).quoteVolume),
        timestamp: Date.now(),
      };

      const memoryResult = await queryMarketMemory(this.supabase, marketConditions);

      if (memoryResult.highRisk.isHighRisk) {
        this.logger.warning(`High-risk pattern detected for ${symbol}`, {
          symbol,
          reason: memoryResult.highRisk.reason,
          lossCount: memoryResult.highRisk.lossCount,
        });

        // Log high-risk flag
        await this.supabase.from('agent_logs').insert({
          agent_name: 'Orchestrator',
          level: 'WARNING',
          message: `High-risk pattern detected: ${memoryResult.highRisk.reason}`,
          metadata: {
            symbol,
            similarPatterns: memoryResult.similarPatterns.length,
            lossCount: memoryResult.highRisk.lossCount,
          },
        });

        // For now, we log but don't block execution
        // In production, you might want to add this as a VETO condition
      }
    } catch (error) {
      this.logger.error(`Market memory query failed for ${symbol}`, error, { symbol });
      // Continue with execution even if memory query fails
    }

    // Execute the trade
    return await this.executeTrade(decision.tradeParams);
  }

  /**
   * Execute a trade via Binance API
   * 
   * Requirements: 5.3, 5.4, 5.5
   * 
   * @param tradeParams - Trade execution parameters
   * @returns Executed trade record
   */
  async executeTrade(tradeParams: TradeParams): Promise<Trade> {
    const { symbol, side, quantity, leverage, stopLoss, isolated, convictionScore } = tradeParams;

    this.logger.info(`Executing trade for ${symbol}`, { tradeParams });

    try {
      // Set leverage
      await this.binanceClient.setLeverage(symbol, leverage);

      // Set margin type to ISOLATED (Requirement 5.4)
      if (isolated) {
        await this.binanceClient.setMarginType(symbol, 'ISOLATED');
      }

      // Place market order
      const binanceSide = side === 'LONG' ? 'BUY' : 'SELL';
      const orderResponse = await this.binanceClient.placeOrder({
        symbol,
        side: binanceSide,
        type: 'MARKET',
        quantity,
        positionSide: 'BOTH',
      });

      const entryPrice = parseFloat(orderResponse.avgPrice);
      const executedQty = parseFloat(orderResponse.executedQty);

      // Create trade record (Requirement 5.5)
      const trade: Omit<Trade, 'id'> = {
        symbol,
        side,
        entry: entryPrice,
        quantity: executedQty,
        leverage,
        stopLoss,
        takeProfit: tradeParams.takeProfit,
        convictionScore,
        status: 'open',
        openedAt: new Date(),
        binanceOrderId: orderResponse.orderId.toString(),
        metadataJson: {
          orderResponse,
          tradeParams,
        },
      };

      // Persist to database
      const { data, error } = await this.supabase
        .from('trades')
        .insert({
          symbol: trade.symbol,
          side: trade.side,
          entry: trade.entry,
          quantity: trade.quantity,
          leverage: trade.leverage,
          stop_loss: trade.stopLoss,
          take_profit: trade.takeProfit,
          conviction_score: trade.convictionScore,
          status: trade.status,
          opened_at: trade.openedAt.toISOString(),
          binance_order_id: trade.binanceOrderId,
          metadata_json: trade.metadataJson,
        })
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to persist trade: ${error.message}`);
      }

      const persistedTrade: Trade = {
        id: data.id,
        symbol: data.symbol,
        side: data.side,
        entry: data.entry,
        quantity: data.quantity,
        leverage: data.leverage,
        stopLoss: data.stop_loss,
        takeProfit: data.take_profit,
        convictionScore: data.conviction_score,
        status: data.status,
        openedAt: new Date(data.opened_at),
        binanceOrderId: data.binance_order_id,
        metadataJson: data.metadata_json,
      };

      this.logger.info(`Trade executed successfully for ${symbol}`, {
        tradeId: persistedTrade.id,
        symbol,
        side,
        entry: entryPrice,
        quantity: executedQty,
      });

      return persistedTrade;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Trade execution failed for ${symbol}`, error, {
        symbol,
        tradeParams,
      });

      // Log execution error
      await this.supabase.from('agent_logs').insert({
        agent_name: 'Orchestrator',
        level: 'ERROR',
        message: `Trade execution failed: ${errorMessage}`,
        metadata: {
          symbol,
          tradeParams,
          error: errorMessage,
        },
      });

      throw error;
    }
  }

  /**
   * Log trade rejection to database
   * 
   * Requirement: 5.2
   * 
   * @param symbol - Trading pair symbol
   * @param agentName - Name of the agent that vetoed
   * @param reason - Rejection reason
   */
  private async logRejection(
    symbol: string,
    agentName: string,
    reason: string
  ): Promise<void> {
    try {
      await this.supabase.from('agent_logs').insert({
        agent_name: agentName,
        level: 'WARNING',
        message: `Trade rejected for ${symbol}: ${reason}`,
        metadata: {
          symbol,
          decision: 'VETO',
          reason,
        },
      });
    } catch (error) {
      this.logger.error('Failed to log rejection', error, {
        symbol,
        agentName,
        reason,
      });
    }
  }

  /**
   * Close all open positions (panic close)
   * 
   * Requirements:
   * - 10.3: Close all open positions at market price
   * - 10.4: Complete within 5 seconds
   * - 10.5: Log all closed positions
   * 
   * @returns Array of closed trades
   */
  async closeAllPositions(): Promise<Trade[]> {
    const startTime = Date.now();
    this.logger.info('Initiating panic close - closing all positions');

    try {
      // Get all open trades from database
      const { data: openTrades, error } = await this.supabase
        .from('trades')
        .select('*')
        .eq('status', 'open');

      if (error) {
        throw new Error(`Failed to fetch open trades: ${error.message}`);
      }

      if (!openTrades || openTrades.length === 0) {
        this.logger.info('No open positions to close');
        return [];
      }

      this.logger.info(`Closing ${openTrades.length} open position(s)`);

      // Close all positions concurrently to meet 5-second requirement
      const closePromises = openTrades.map(trade => this.closePosition(trade));
      
      // Use Promise.allSettled to ensure we attempt to close all positions
      // even if some fail
      const results = await Promise.allSettled(closePromises);

      // Collect successfully closed trades
      const closedTrades: Trade[] = [];
      const failedTrades: string[] = [];

      results.forEach((result, index) => {
        if (result.status === 'fulfilled' && result.value) {
          closedTrades.push(result.value);
        } else if (result.status === 'rejected') {
          failedTrades.push(openTrades[index].symbol);
        }
      });

      const elapsedTime = Date.now() - startTime;
      
      // Log completion with timing information (Requirement 10.5)
      this.logger.info('Panic close complete', {
        totalPositions: openTrades.length,
        closedCount: closedTrades.length,
        failedCount: failedTrades.length,
        failedSymbols: failedTrades,
        elapsedTimeMs: elapsedTime,
        withinTimeLimit: elapsedTime <= 5000,
      });

      // Log each closed position (Requirement 10.5)
      for (const trade of closedTrades) {
        await this.supabase.from('agent_logs').insert({
          agent_name: 'Orchestrator',
          level: 'INFO',
          message: `Panic close: Closed position for ${trade.symbol}`,
          metadata: {
            tradeId: trade.id,
            symbol: trade.symbol,
            side: trade.side,
            entry: trade.entry,
            exit: trade.exit,
            pnl: trade.pnl,
            pnlPercent: trade.pnlPercent,
          },
        });
      }

      // Warn if we exceeded the 5-second limit
      if (elapsedTime > 5000) {
        this.logger.warning('Panic close exceeded 5-second time limit', {
          elapsedTimeMs: elapsedTime,
          positionCount: openTrades.length,
        });
      }

      return closedTrades;
    } catch (error) {
      this.logger.error('Panic close failed', error);
      throw error;
    }
  }

  /**
   * Close a single position
   * 
   * @param trade - Trade database record to close
   * @returns Closed trade or null if failed
   */
  private async closePosition(trade: any): Promise<Trade | null> {
    try {
      // Place opposite market order to close position (Requirement 10.3)
      const closeSide = trade.side === 'LONG' ? 'SELL' : 'BUY';
      const closeOrder = await this.binanceClient.placeOrder({
        symbol: trade.symbol,
        side: closeSide,
        type: 'MARKET',
        quantity: trade.quantity,
        reduceOnly: true,
        positionSide: 'BOTH',
      });

      const exitPrice = parseFloat(closeOrder.avgPrice);
      const pnl = trade.side === 'LONG'
        ? (exitPrice - trade.entry) * trade.quantity
        : (trade.entry - exitPrice) * trade.quantity;
      const pnlPercent = (pnl / (trade.entry * trade.quantity)) * 100;

      // Update trade in database
      const { data: updatedTrade, error: updateError } = await this.supabase
        .from('trades')
        .update({
          exit: exitPrice,
          pnl,
          pnl_percent: pnlPercent,
          status: 'closed',
          closed_at: new Date().toISOString(),
        })
        .eq('id', trade.id)
        .select()
        .single();

      if (updateError) {
        this.logger.error(`Failed to update closed trade ${trade.id}`, updateError);
        return null;
      }

      return {
        id: updatedTrade.id,
        symbol: updatedTrade.symbol,
        side: updatedTrade.side,
        entry: updatedTrade.entry,
        exit: updatedTrade.exit,
        quantity: updatedTrade.quantity,
        leverage: updatedTrade.leverage,
        pnl: updatedTrade.pnl,
        pnlPercent: updatedTrade.pnl_percent,
        stopLoss: updatedTrade.stop_loss,
        takeProfit: updatedTrade.take_profit,
        convictionScore: updatedTrade.conviction_score,
        status: updatedTrade.status,
        openedAt: new Date(updatedTrade.opened_at),
        closedAt: new Date(updatedTrade.closed_at),
        binanceOrderId: updatedTrade.binance_order_id,
        metadataJson: updatedTrade.metadata_json,
      };
    } catch (error) {
      this.logger.error(`Failed to close position for ${trade.symbol}`, error, {
        tradeId: trade.id,
        symbol: trade.symbol,
      });
      return null;
    }
  }
}
