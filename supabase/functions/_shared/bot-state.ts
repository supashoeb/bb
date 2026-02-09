/**
 * Bot State Management
 * 
 * Requirements:
 * - 14.5: Persist bot state (running, stopped, paused) in database
 * - 14.6: Read and display current bot state
 */

import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { BotConfig } from './types.ts';
import { Logger, createLogger } from './logging.ts';

export type BotState = 'running' | 'stopped' | 'paused';
export type BotMode = 'testnet' | 'mainnet';

export class BotStateManager {
  private logger: Logger;
  private supabase: SupabaseClient;

  constructor(supabase: SupabaseClient) {
    this.logger = createLogger('bot-state-manager');
    this.supabase = supabase;
  }

  /**
   * Read the current bot state from database
   * 
   * Requirement: 14.6
   * 
   * @returns Current bot configuration
   */
  async readBotState(): Promise<BotConfig> {
    try {
      const { data, error } = await this.supabase
        .from('bot_config')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (error) {
        throw new Error(`Failed to read bot state: ${error.message}`);
      }

      if (!data) {
        throw new Error('No bot configuration found in database');
      }

      const botConfig: BotConfig = {
        id: data.id,
        state: data.state as BotState,
        mode: data.mode as BotMode,
        lastScan: data.last_scan ? new Date(data.last_scan) : undefined,
        configJson: data.config_json,
        createdAt: new Date(data.created_at),
        updatedAt: new Date(data.updated_at),
      };

      this.logger.info('Bot state read successfully', { state: botConfig.state, mode: botConfig.mode });
      return botConfig;
    } catch (error) {
      this.logger.error('Failed to read bot state', error);
      throw error;
    }
  }

  /**
   * Write bot state to database
   * 
   * Requirement: 14.5
   * 
   * @param state - New bot state
   * @returns Updated bot configuration
   */
  async writeBotState(state: BotState): Promise<BotConfig> {
    try {
      // Get current config to update
      const currentConfig = await this.readBotState();

      const { data, error } = await this.supabase
        .from('bot_config')
        .update({
          state,
          updated_at: new Date().toISOString(),
        })
        .eq('id', currentConfig.id)
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to write bot state: ${error.message}`);
      }

      const updatedConfig: BotConfig = {
        id: data.id,
        state: data.state as BotState,
        mode: data.mode as BotMode,
        lastScan: data.last_scan ? new Date(data.last_scan) : undefined,
        configJson: data.config_json,
        createdAt: new Date(data.created_at),
        updatedAt: new Date(data.updated_at),
      };

      this.logger.info('Bot state updated successfully', {
        previousState: currentConfig.state,
        newState: state,
      });

      return updatedConfig;
    } catch (error) {
      this.logger.error('Failed to write bot state', error, { state });
      throw error;
    }
  }

  /**
   * Update bot mode (testnet/mainnet)
   * 
   * @param mode - New bot mode
   * @returns Updated bot configuration
   */
  async updateBotMode(mode: BotMode): Promise<BotConfig> {
    try {
      const currentConfig = await this.readBotState();

      const { data, error } = await this.supabase
        .from('bot_config')
        .update({
          mode,
          updated_at: new Date().toISOString(),
        })
        .eq('id', currentConfig.id)
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to update bot mode: ${error.message}`);
      }

      const updatedConfig: BotConfig = {
        id: data.id,
        state: data.state as BotState,
        mode: data.mode as BotMode,
        lastScan: data.last_scan ? new Date(data.last_scan) : undefined,
        configJson: data.config_json,
        createdAt: new Date(data.created_at),
        updatedAt: new Date(data.updated_at),
      };

      this.logger.info('Bot mode updated successfully', {
        previousMode: currentConfig.mode,
        newMode: mode,
      });

      return updatedConfig;
    } catch (error) {
      this.logger.error('Failed to update bot mode', error, { mode });
      throw error;
    }
  }

  /**
   * Update last scan timestamp
   * 
   * @returns Updated bot configuration
   */
  async updateLastScan(): Promise<BotConfig> {
    try {
      const currentConfig = await this.readBotState();

      const { data, error } = await this.supabase
        .from('bot_config')
        .update({
          last_scan: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', currentConfig.id)
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to update last scan: ${error.message}`);
      }

      const updatedConfig: BotConfig = {
        id: data.id,
        state: data.state as BotState,
        mode: data.mode as BotMode,
        lastScan: data.last_scan ? new Date(data.last_scan) : undefined,
        configJson: data.config_json,
        createdAt: new Date(data.created_at),
        updatedAt: new Date(data.updated_at),
      };

      this.logger.info('Last scan timestamp updated');
      return updatedConfig;
    } catch (error) {
      this.logger.error('Failed to update last scan', error);
      throw error;
    }
  }

  /**
   * Check if bot is in running state
   * 
   * @returns True if bot is running
   */
  async isRunning(): Promise<boolean> {
    const config = await this.readBotState();
    return config.state === 'running';
  }

  /**
   * Check if bot is in paused state
   * 
   * @returns True if bot is paused
   */
  async isPaused(): Promise<boolean> {
    const config = await this.readBotState();
    return config.state === 'paused';
  }

  /**
   * Check if bot is in stopped state
   * 
   * @returns True if bot is stopped
   */
  async isStopped(): Promise<boolean> {
    const config = await this.readBotState();
    return config.state === 'stopped';
  }

  /**
   * Transition bot state with validation
   * 
   * Valid transitions:
   * - stopped -> running
   * - running -> paused
   * - running -> stopped
   * - paused -> running
   * - paused -> stopped
   * 
   * @param newState - Target state
   * @returns Updated bot configuration
   */
  async transitionState(newState: BotState): Promise<BotConfig> {
    const currentConfig = await this.readBotState();
    const currentState = currentConfig.state;

    // Validate state transition
    const validTransitions: Record<BotState, BotState[]> = {
      stopped: ['running'],
      running: ['paused', 'stopped'],
      paused: ['running', 'stopped'],
    };

    if (!validTransitions[currentState].includes(newState)) {
      throw new Error(
        `Invalid state transition: ${currentState} -> ${newState}. ` +
        `Valid transitions from ${currentState}: ${validTransitions[currentState].join(', ')}`
      );
    }

    return await this.writeBotState(newState);
  }
}

/**
 * Create a BotStateManager instance
 * 
 * @param supabase - Supabase client
 * @returns BotStateManager instance
 */
export function createBotStateManager(supabase: SupabaseClient): BotStateManager {
  return new BotStateManager(supabase);
}

/**
 * Helper function to get bot state
 * Convenience wrapper for BotStateManager.readBotState()
 */
export async function getBotState(supabase: SupabaseClient): Promise<BotConfig> {
  const manager = createBotStateManager(supabase);
  return await manager.readBotState();
}

/**
 * Helper function to update bot state
 * Convenience wrapper for BotStateManager.writeBotState()
 */
export async function updateBotState(supabase: SupabaseClient, state: BotState): Promise<BotConfig> {
  const manager = createBotStateManager(supabase);
  return await manager.writeBotState(state);
}

/**
 * Helper function to update bot mode
 * Convenience wrapper for BotStateManager.updateBotMode()
 */
export async function updateBotMode(supabase: SupabaseClient, mode: BotMode): Promise<BotConfig> {
  const manager = createBotStateManager(supabase);
  return await manager.updateBotMode(mode);
}
