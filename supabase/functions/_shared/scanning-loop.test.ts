/**
 * Tests for Scanning Loop
 */

import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { BotStateManager } from './bot-state.ts';
import { AssetScanner } from './asset-scanner.ts';
import { Orchestrator } from './orchestrator.ts';
import { ScanningLoop, ScanningLoopConfig } from './scanning-loop.ts';
import { Asset, Trade } from './types.ts';

// Mock implementations
class MockBotStateManager {
  private state: 'running' | 'stopped' | 'paused' = 'stopped';
  private lastScanUpdated = false;

  async readBotState() {
    return {
      id: 'test-id',
      state: this.state,
      mode: 'testnet' as const,
      lastScan: undefined,
      configJson: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  async updateLastScan() {
    this.lastScanUpdated = true;
    return await this.readBotState();
  }

  setState(state: 'running' | 'stopped' | 'paused') {
    this.state = state;
  }

  wasLastScanUpdated(): boolean {
    return this.lastScanUpdated;
  }

  resetLastScanFlag() {
    this.lastScanUpdated = false;
  }
}

class MockAssetScanner {
  private mockAssets: Asset[] = [];

  async scanAssets(): Promise<Asset[]> {
    return this.mockAssets;
  }

  setMockAssets(assets: Asset[]) {
    this.mockAssets = assets;
  }
}

class MockOrchestrator {
  private executedSymbols: string[] = [];

  async executeConsensus(symbol: string): Promise<Trade | null> {
    this.executedSymbols.push(symbol);
    
    // Return a mock trade for testing
    return {
      id: `trade-${symbol}`,
      symbol,
      side: 'LONG',
      entry: 100,
      quantity: 1,
      leverage: 5,
      stopLoss: 95,
      convictionScore: 75,
      status: 'open',
      openedAt: new Date(),
    };
  }

  getExecutedSymbols(): string[] {
    return this.executedSymbols;
  }

  resetExecutedSymbols() {
    this.executedSymbols = [];
  }
}

Deno.test('ScanningLoop: respects bot state - skips when stopped', async () => {
  const stateManager = new MockBotStateManager() as any;
  const assetScanner = new MockAssetScanner() as any;
  const orchestrator = new MockOrchestrator() as any;

  assetScanner.setMockAssets([
    {
      symbol: 'BTCUSDT',
      volume24h: 100_000_000,
      lastPrice: 50000,
      scannedAt: new Date(),
    },
  ]);

  const config: ScanningLoopConfig = {
    scanIntervalMs: 1000,
    maxConcurrentEvaluations: 3,
    enableMemoryRecording: true,
  };

  const loop = new ScanningLoop(stateManager, assetScanner, orchestrator, config);

  // Bot is stopped - should not evaluate assets
  stateManager.setState('stopped');
  
  // Manually trigger one scan cycle
  await (loop as any).runScanCycle();

  // No symbols should have been evaluated
  assertEquals(orchestrator.getExecutedSymbols().length, 0);
});

Deno.test('ScanningLoop: evaluates assets when running', async () => {
  const stateManager = new MockBotStateManager() as any;
  const assetScanner = new MockAssetScanner() as any;
  const orchestrator = new MockOrchestrator() as any;

  assetScanner.setMockAssets([
    {
      symbol: 'BTCUSDT',
      volume24h: 100_000_000,
      lastPrice: 50000,
      scannedAt: new Date(),
    },
    {
      symbol: 'ETHUSDT',
      volume24h: 80_000_000,
      lastPrice: 3000,
      scannedAt: new Date(),
    },
  ]);

  const config: ScanningLoopConfig = {
    scanIntervalMs: 1000,
    maxConcurrentEvaluations: 3,
    enableMemoryRecording: true,
  };

  const loop = new ScanningLoop(stateManager, assetScanner, orchestrator, config);

  // Set bot to running
  stateManager.setState('running');
  
  // Manually trigger one scan cycle
  await (loop as any).runScanCycle();

  // Both symbols should have been evaluated
  const executedSymbols = orchestrator.getExecutedSymbols();
  assertEquals(executedSymbols.length, 2);
  assertEquals(executedSymbols.includes('BTCUSDT'), true);
  assertEquals(executedSymbols.includes('ETHUSDT'), true);
});

Deno.test('ScanningLoop: updates last scan timestamp after cycle', async () => {
  const stateManager = new MockBotStateManager() as any;
  const assetScanner = new MockAssetScanner() as any;
  const orchestrator = new MockOrchestrator() as any;

  assetScanner.setMockAssets([
    {
      symbol: 'BTCUSDT',
      volume24h: 100_000_000,
      lastPrice: 50000,
      scannedAt: new Date(),
    },
  ]);

  const config: ScanningLoopConfig = {
    scanIntervalMs: 1000,
    maxConcurrentEvaluations: 3,
    enableMemoryRecording: true,
  };

  const loop = new ScanningLoop(stateManager, assetScanner, orchestrator, config);

  // Set bot to running
  stateManager.setState('running');
  stateManager.resetLastScanFlag();
  
  // Manually trigger one scan cycle
  await (loop as any).runScanCycle();

  // Last scan should have been updated
  assertEquals(stateManager.wasLastScanUpdated(), true);
});

Deno.test('ScanningLoop: handles empty asset list gracefully', async () => {
  const stateManager = new MockBotStateManager() as any;
  const assetScanner = new MockAssetScanner() as any;
  const orchestrator = new MockOrchestrator() as any;

  // No assets
  assetScanner.setMockAssets([]);

  const config: ScanningLoopConfig = {
    scanIntervalMs: 1000,
    maxConcurrentEvaluations: 3,
    enableMemoryRecording: true,
  };

  const loop = new ScanningLoop(stateManager, assetScanner, orchestrator, config);

  // Set bot to running
  stateManager.setState('running');
  stateManager.resetLastScanFlag();
  
  // Manually trigger one scan cycle
  await (loop as any).runScanCycle();

  // No symbols should have been evaluated
  assertEquals(orchestrator.getExecutedSymbols().length, 0);
  
  // But last scan should still be updated
  assertEquals(stateManager.wasLastScanUpdated(), true);
});

Deno.test('ScanningLoop: respects maxConcurrentEvaluations', async () => {
  const stateManager = new MockBotStateManager() as any;
  const assetScanner = new MockAssetScanner() as any;
  const orchestrator = new MockOrchestrator() as any;

  // Create 10 assets
  const assets: Asset[] = [];
  for (let i = 0; i < 10; i++) {
    assets.push({
      symbol: `ASSET${i}USDT`,
      volume24h: 100_000_000,
      lastPrice: 100,
      scannedAt: new Date(),
    });
  }
  assetScanner.setMockAssets(assets);

  const config: ScanningLoopConfig = {
    scanIntervalMs: 1000,
    maxConcurrentEvaluations: 3, // Process 3 at a time
    enableMemoryRecording: true,
  };

  const loop = new ScanningLoop(stateManager, assetScanner, orchestrator, config);

  // Set bot to running
  stateManager.setState('running');
  
  // Manually trigger one scan cycle
  await (loop as any).runScanCycle();

  // All 10 symbols should eventually be evaluated
  assertEquals(orchestrator.getExecutedSymbols().length, 10);
});

Deno.test('ScanningLoop: isLoopRunning returns correct state', async () => {
  const stateManager = new MockBotStateManager() as any;
  const assetScanner = new MockAssetScanner() as any;
  const orchestrator = new MockOrchestrator() as any;

  const config: ScanningLoopConfig = {
    scanIntervalMs: 1000,
    maxConcurrentEvaluations: 3,
    enableMemoryRecording: true,
  };

  const loop = new ScanningLoop(stateManager, assetScanner, orchestrator, config);

  // Initially not running
  assertEquals(loop.isLoopRunning(), false);

  // After start
  await loop.start();
  assertEquals(loop.isLoopRunning(), true);

  // After stop
  loop.stop();
  assertEquals(loop.isLoopRunning(), false);
});

Deno.test('ScanningLoop: getConfig returns configuration', () => {
  const stateManager = new MockBotStateManager() as any;
  const assetScanner = new MockAssetScanner() as any;
  const orchestrator = new MockOrchestrator() as any;

  const config: ScanningLoopConfig = {
    scanIntervalMs: 5000,
    maxConcurrentEvaluations: 5,
    enableMemoryRecording: false,
  };

  const loop = new ScanningLoop(stateManager, assetScanner, orchestrator, config);

  const retrievedConfig = loop.getConfig();
  assertEquals(retrievedConfig.scanIntervalMs, 5000);
  assertEquals(retrievedConfig.maxConcurrentEvaluations, 5);
  assertEquals(retrievedConfig.enableMemoryRecording, false);
});
