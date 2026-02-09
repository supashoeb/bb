/**
 * Scanning Loop - Scheduled loop that scans assets and evaluates opportunities
 * 
 * Requirements:
 * - 1.4: Execute on configurable interval
 * - Bot state management: Only run when state = 'running'
 */

import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { Logger, createLogger } from './logging.ts';
import { BotStateManager } from './bot-state.ts';
import { AssetScanner } from './asset-scanner.ts';
import { Orchestrator } from './orchestrator.ts';
import { Asset } from './types.ts';

export interface ScanningLoopConfig {
  scanIntervalMs: number;
  maxConcurrentEvaluations: number;
  enableMemoryRecording: boolean;
}

export class ScanningLoop {
  private logger: Logger;
  private stateManager: BotStateManager;
  private assetScanner: AssetScanner;
  private orchestrator: Orchestrator;
  private config: ScanningLoopConfig;
  private isRunning: boolean = false;
  private loopHandle?: number;

  constructor(
    stateManager: BotStateManager,
    assetScanner: AssetScanner,
    orchestrator: Orchestrator,
    config: ScanningLoopConfig
  ) {
    this.logger = createLogger('scanning-loop');
    this.stateManager = stateManager;
    this.assetScanner = assetScanner;
    this.orchestrator = orchestrator;
    this.config = config;
  }

  /**
   * Start the scanning loop
   * 
   * The loop will:
   * 1. Check bot state
   * 2. If running, scan assets
   * 3. Evaluate each asset through orchestrator
   * 4. Wait for configured interval
   * 5. Repeat
   * 
   * Requirement: 1.4
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      this.logger.warning('Scanning loop is already running');
      return;
    }

    this.isRunning = true;
    this.logger.info('Starting scanning loop', {
      scanIntervalMs: this.config.scanIntervalMs,
      maxConcurrentEvaluations: this.config.maxConcurrentEvaluations,
    });

    // Run the first scan immediately
    await this.runScanCycle();

    // Schedule subsequent scans
    this.loopHandle = setInterval(
      () => this.runScanCycle(),
      this.config.scanIntervalMs
    ) as unknown as number;
  }

  /**
   * Stop the scanning loop
   */
  stop(): void {
    if (!this.isRunning) {
      this.logger.warning('Scanning loop is not running');
      return;
    }

    this.isRunning = false;

    if (this.loopHandle !== undefined) {
      clearInterval(this.loopHandle);
      this.loopHandle = undefined;
    }

    this.logger.info('Scanning loop stopped');
  }

  /**
   * Run a single scan cycle
   * 
   * This method:
   * 1. Checks if bot is in 'running' state
   * 2. Scans assets if running
   * 3. Evaluates opportunities for each asset
   * 4. Updates last scan timestamp
   */
  private async runScanCycle(): Promise<void> {
    try {
      // Check bot state
      const botState = await this.stateManager.readBotState();

      if (botState.state !== 'running') {
        this.logger.info('Bot is not running, skipping scan cycle', {
          currentState: botState.state,
        });
        return;
      }

      this.logger.info('Starting scan cycle');

      // Scan assets
      const assets = await this.assetScanner.scanAssets();

      if (assets.length === 0) {
        this.logger.warning('No assets found in scan');
        await this.stateManager.updateLastScan();
        return;
      }

      this.logger.info(`Evaluating ${assets.length} assets`);

      // Evaluate opportunities for each asset
      await this.evaluateAssets(assets);

      // Update last scan timestamp
      await this.stateManager.updateLastScan();

      this.logger.info('Scan cycle completed successfully', {
        assetsScanned: assets.length,
      });
    } catch (error) {
      this.logger.error('Scan cycle failed', error);
      // Don't throw - let the loop continue on next interval
    }
  }

  /**
   * Evaluate trading opportunities for a list of assets
   * 
   * @param assets - List of assets to evaluate
   */
  private async evaluateAssets(assets: Asset[]): Promise<void> {
    const { maxConcurrentEvaluations } = this.config;

    // Process assets in batches to limit concurrency
    for (let i = 0; i < assets.length; i += maxConcurrentEvaluations) {
      const batch = assets.slice(i, i + maxConcurrentEvaluations);

      // Evaluate batch concurrently
      const evaluationPromises = batch.map(asset =>
        this.evaluateAsset(asset)
      );

      await Promise.allSettled(evaluationPromises);
    }
  }

  /**
   * Evaluate a single asset through the orchestrator
   * 
   * @param asset - Asset to evaluate
   */
  private async evaluateAsset(asset: Asset): Promise<void> {
    try {
      this.logger.info(`Evaluating ${asset.symbol}`, {
        symbol: asset.symbol,
        volume24h: asset.volume24h,
      });

      // Execute consensus evaluation
      const trade = await this.orchestrator.executeConsensus(asset.symbol);

      if (trade) {
        this.logger.info(`Trade executed for ${asset.symbol}`, {
          tradeId: trade.id,
          symbol: asset.symbol,
          side: trade.side,
          entry: trade.entry,
        });
      } else {
        this.logger.info(`No trade executed for ${asset.symbol}`, {
          symbol: asset.symbol,
        });
      }
    } catch (error) {
      this.logger.error(`Failed to evaluate ${asset.symbol}`, error, {
        symbol: asset.symbol,
      });
      // Don't throw - continue with other assets
    }
  }

  /**
   * Get the current running state of the loop
   * 
   * @returns True if loop is running
   */
  isLoopRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Get the current configuration
   * 
   * @returns Current scanning loop configuration
   */
  getConfig(): ScanningLoopConfig {
    return { ...this.config };
  }

  /**
   * Update the scan interval
   * 
   * @param intervalMs - New interval in milliseconds
   */
  updateScanInterval(intervalMs: number): void {
    this.config.scanIntervalMs = intervalMs;

    // If running, restart with new interval
    if (this.isRunning) {
      this.stop();
      this.start();
    }

    this.logger.info('Scan interval updated', { scanIntervalMs: intervalMs });
  }
}

/**
 * Create a ScanningLoop instance with default configuration
 * 
 * @param stateManager - Bot state manager
 * @param assetScanner - Asset scanner
 * @param orchestrator - Orchestrator
 * @param customConfig - Optional custom configuration
 * @returns ScanningLoop instance
 */
export function createScanningLoop(
  stateManager: BotStateManager,
  assetScanner: AssetScanner,
  orchestrator: Orchestrator,
  customConfig?: Partial<ScanningLoopConfig>
): ScanningLoop {
  const defaultConfig: ScanningLoopConfig = {
    scanIntervalMs: parseInt(Deno.env.get('SCAN_INTERVAL_MS') || '300000'), // 5 minutes
    maxConcurrentEvaluations: parseInt(Deno.env.get('MAX_CONCURRENT_EVALUATIONS') || '3'),
    enableMemoryRecording: Deno.env.get('ENABLE_MEMORY_RECORDING') !== 'false',
  };

  const config = { ...defaultConfig, ...customConfig };

  return new ScanningLoop(stateManager, assetScanner, orchestrator, config);
}
