import { AgentResult, AgentDecision } from './types.ts';
import { Logger, createLogger } from './logging.ts';
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

/**
 * Abstract base class for all trading agents
 * Provides shared functionality for logging, timeout handling, and database persistence
 * 
 * Requirements: 12.1 - BaseAgent abstract class with analyze, decide, and log methods
 */
export abstract class BaseAgent {
  protected logger: Logger;
  protected supabase: SupabaseClient;
  protected readonly timeoutMs: number = 10000; // 10 seconds per agent

  constructor(
    protected readonly agentName: string,
    supabaseUrl: string,
    supabaseKey: string
  ) {
    this.logger = createLogger(agentName);
    this.supabase = createClient(supabaseUrl, supabaseKey);
  }

  /**
   * Abstract method: Analyze a trading opportunity
   * Must be implemented by concrete agent classes
   * 
   * @param symbol - The trading pair symbol (e.g., 'BTCUSDT')
   * @param context - Additional context data needed for analysis
   * @returns Promise resolving to an AgentResult
   */
  abstract analyze(symbol: string, context?: Record<string, any>): Promise<AgentResult>;

  /**
   * Make a decision with timeout handling
   * Wraps the analyze method with a timeout to ensure agents don't hang
   * 
   * @param symbol - The trading pair symbol
   * @param context - Additional context data
   * @returns Promise resolving to an AgentResult
   */
  async decide(symbol: string, context?: Record<string, any>): Promise<AgentResult> {
    this.logger.info(`Starting decision for ${symbol}`, { agentName: this.agentName });

    try {
      // Create a timeout promise
      const timeoutPromise = new Promise<AgentResult>((_, reject) => {
        setTimeout(() => {
          reject(new Error(`Agent ${this.agentName} timed out after ${this.timeoutMs}ms`));
        }, this.timeoutMs);
      });

      // Race between analysis and timeout
      const result = await Promise.race([
        this.analyze(symbol, context),
        timeoutPromise,
      ]);

      // Log the decision
      await this.log(result.decision, result.reason || 'No reason provided', result.metadata);

      this.logger.info(`Decision complete for ${symbol}`, {
        agentName: this.agentName,
        decision: result.decision,
        reason: result.reason,
      });

      return result;
    } catch (error) {
      // Handle timeout or analysis errors
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Decision failed for ${symbol}`, error, {
        agentName: this.agentName,
        symbol,
      });

      // Log the error to database
      await this.log('VETO', errorMessage, { error: errorMessage });

      // Return VETO on error for safety
      return {
        decision: 'VETO',
        reason: errorMessage,
        metadata: { error: errorMessage },
      };
    }
  }

  /**
   * Log agent decision to database
   * Persists all agent decisions to the agent_logs table
   * 
   * @param decision - The agent's decision (APPROVE or VETO)
   * @param message - Description of the decision
   * @param metadata - Additional metadata to store
   */
  async log(
    decision: AgentDecision,
    message: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    try {
      const level = decision === 'VETO' ? 'WARNING' : 'INFO';
      
      const logEntry = {
        agent_name: this.agentName,
        level,
        message,
        metadata: {
          ...metadata,
          decision,
        },
        created_at: new Date().toISOString(),
      };

      const { error } = await this.supabase
        .from('agent_logs')
        .insert(logEntry);

      if (error) {
        this.logger.error('Failed to persist log to database', error, {
          agentName: this.agentName,
          logEntry,
        });
      }
    } catch (error) {
      // Don't throw on logging errors - just log to console
      this.logger.error('Exception while logging to database', error, {
        agentName: this.agentName,
      });
    }
  }

  /**
   * Get the agent's name
   */
  getName(): string {
    return this.agentName;
  }

  /**
   * Get the configured timeout in milliseconds
   */
  getTimeout(): number {
    return this.timeoutMs;
  }
}
