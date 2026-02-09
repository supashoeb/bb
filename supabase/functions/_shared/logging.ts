import { AgentLog } from './types.ts';
import { getErrorMessage, getStackTrace } from './error-handling.ts';
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

export type LogLevel = 'INFO' | 'WARNING' | 'ERROR';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  component: string;
  message: string;
  metadata?: Record<string, any>;
}

/**
 * Structured logger for the trading cluster
 * Requirements: 7.1, 7.2, 7.4 - Log all agent decisions with stack traces for errors
 */
export class Logger {
  private component: string;
  private supabase?: SupabaseClient;

  constructor(component: string, supabaseUrl?: string, supabaseKey?: string) {
    this.component = component;
    if (supabaseUrl && supabaseKey) {
      this.supabase = createClient(supabaseUrl, supabaseKey);
    }
  }

  /**
   * Log an info message
   * Requirement 7.1: Log all agent decisions to agent_logs table
   */
  info(message: string, metadata?: Record<string, any>): void {
    this.log('INFO', message, metadata);
  }

  /**
   * Log a warning message
   * Requirement 7.1: Log all agent decisions to agent_logs table
   */
  warning(message: string, metadata?: Record<string, any>): void {
    this.log('WARNING', message, metadata);
  }

  /**
   * Log an error message
   * Requirement 7.4: Include full stack trace in ERROR-level logs
   */
  error(message: string, error?: unknown, metadata?: Record<string, any>): void {
    const errorMetadata = {
      ...metadata,
      error: error ? getErrorMessage(error) : undefined,
      stackTrace: error ? getStackTrace(error) : undefined,
    };
    this.log('ERROR', message, errorMetadata);
  }

  /**
   * Internal log method
   * Requirement 7.2: Include agent name, level, message, and metadata
   */
  private log(level: LogLevel, message: string, metadata?: Record<string, any>): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      component: this.component,
      message,
      metadata,
    };

    // Console output with color coding
    const prefix = this.getLogPrefix(level);
    const metadataStr = metadata ? ` ${JSON.stringify(metadata)}` : '';
    console.log(`${prefix} [${this.component}] ${message}${metadataStr}`);

    // Persist to database if Supabase client is available
    if (this.supabase) {
      this.persistToDatabase(level, message, metadata).catch((err) => {
        console.error('Failed to persist log to database:', err);
      });
    }
  }

  /**
   * Persist log entry to agent_logs table
   * Requirements: 7.1, 7.2, 7.4
   */
  private async persistToDatabase(
    level: LogLevel,
    message: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    if (!this.supabase) {
      return;
    }

    try {
      const logEntry = {
        agent_name: this.component,
        level,
        message,
        metadata,
        created_at: new Date().toISOString(),
      };

      const { error } = await this.supabase
        .from('agent_logs')
        .insert(logEntry);

      if (error) {
        console.error('Database insert error:', error);
      }
    } catch (err) {
      console.error('Exception while persisting log:', err);
    }
  }

  /**
   * Get colored prefix for log level
   */
  private getLogPrefix(level: LogLevel): string {
    switch (level) {
      case 'INFO':
        return '✓';
      case 'WARNING':
        return '⚠';
      case 'ERROR':
        return '✗';
    }
  }

  /**
   * Create an AgentLog object for database persistence
   * Requirement 7.2: Include agent name, level, message, and metadata
   */
  createAgentLog(
    agentName: string,
    level: LogLevel,
    message: string,
    metadata?: Record<string, any>
  ): Omit<AgentLog, 'id' | 'createdAt'> {
    return {
      agentName,
      level,
      message,
      metadata,
    };
  }

  /**
   * Log an agent decision to the database
   * Requirements: 7.1, 7.2 - Log all agent decisions with complete information
   */
  async logAgentDecision(
    agentName: string,
    level: LogLevel,
    message: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    if (!this.supabase) {
      console.warn('Cannot log agent decision: Supabase client not initialized');
      return;
    }

    try {
      const logEntry = {
        agent_name: agentName,
        level,
        message,
        metadata,
        created_at: new Date().toISOString(),
      };

      const { error } = await this.supabase
        .from('agent_logs')
        .insert(logEntry);

      if (error) {
        console.error('Failed to log agent decision:', error);
      }
    } catch (err) {
      console.error('Exception while logging agent decision:', err);
    }
  }
}

/**
 * Create a logger instance for a component
 * @param component - Component name (e.g., 'orchestrator', 'researcher-agent')
 * @param supabaseUrl - Optional Supabase URL for database logging
 * @param supabaseKey - Optional Supabase key for database logging
 */
export function createLogger(component: string, supabaseUrl?: string, supabaseKey?: string): Logger {
  return new Logger(component, supabaseUrl, supabaseKey);
}

/**
 * Global logger instances for common components
 * Note: These loggers only log to console. For database logging, create a logger with Supabase credentials.
 */
export const loggers = {
  orchestrator: createLogger('orchestrator'),
  scanner: createLogger('asset-scanner'),
  researcher: createLogger('researcher-agent'),
  analyst: createLogger('analyst-agent'),
  riskManager: createLogger('risk-manager-agent'),
  database: createLogger('database'),
  api: createLogger('api-client'),
};

/**
 * Standalone helper function to log agent decisions
 * Convenience wrapper for logging to database without creating a Logger instance
 * 
 * @param supabase - Supabase client
 * @param agentName - Name of the agent
 * @param level - Log level
 * @param message - Log message
 * @param metadata - Optional metadata
 */
export async function logAgentDecision(
  supabase: SupabaseClient,
  agentName: string,
  level: LogLevel,
  message: string,
  metadata?: Record<string, any>
): Promise<void> {
  try {
    const logEntry = {
      agent_name: agentName,
      level,
      message,
      metadata,
      created_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('agent_logs')
      .insert(logEntry);

    if (error) {
      console.error('Failed to log agent decision:', error);
    }
  } catch (err) {
    console.error('Exception while logging agent decision:', err);
  }
}
