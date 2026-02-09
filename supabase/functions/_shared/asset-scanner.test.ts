import { assertEquals, assertExists } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import fc from 'fast-check';
import { AssetScanner } from './asset-scanner.ts';
import { BinanceClient } from './binance-client.ts';
import { BinanceFuturesPair, Binance24hrTicker } from './types.ts';

// Mock Binance client for testing
class MockBinanceClient extends BinanceClient {
  constructor() {
    // Use dummy credentials for mock
    super('mock-key', 'mock-secret', 'testnet');
  }

  override async getFuturesPairs(): Promise<BinanceFuturesPair[]> {
    return [];
  }

  override async get24hrTickers(): Promise<Binance24hrTicker[]> {
    return [];
  }
}

// Test configuration
const MOCK_SUPABASE_URL = 'https://mock.supabase.co';
const MOCK_SUPABASE_KEY = 'mock-key';
const VOLUME_THRESHOLD = 50_000_000;

// **Feature: autonomous-trading-cluster, Property 1: Volume filtering correctness**
Deno.test({
  name: 'Property 1: Volume filtering correctness - all filtered assets have volume > threshold',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    fc.assert(
      fc.property(
        // Generate array of futures pairs with random volumes
        fc.array(
          fc.record({
            symbol: fc.string({ minLength: 6, maxLength: 10 }).map(s => s.toUpperCase() + 'USDT'),
            pair: fc.constant('BTCUSDT'),
            contractType: fc.constant('PERPETUAL'),
            deliveryDate: fc.constant(0),
            onboardDate: fc.nat(),
            status: fc.constant('TRADING'),
            baseAsset: fc.string({ minLength: 3, maxLength: 5 }).map(s => s.toUpperCase()),
            quoteAsset: fc.constant('USDT'),
            marginAsset: fc.constant('USDT'),
            pricePrecision: fc.constant(2),
            quantityPrecision: fc.constant(3),
            baseAssetPrecision: fc.constant(8),
            quotePrecision: fc.constant(8),
          }),
          { minLength: 10, maxLength: 100 }
        ),
        // Generate corresponding tickers with volumes ranging from 0 to 200M
        fc.integer({ min: 0, max: 200_000_000 }),
        (pairs, volumeMultiplier) => {
          // Create scanner instance
          const mockClient = new MockBinanceClient();
          const scanner = new AssetScanner(
            mockClient,
            MOCK_SUPABASE_URL,
            MOCK_SUPABASE_KEY,
            VOLUME_THRESHOLD
          );

          // Create ticker map with varying volumes
          const tickerMap = new Map<string, Binance24hrTicker>();
          
          for (let i = 0; i < pairs.length; i++) {
            const pair = pairs[i];
            // Distribute volumes across the range
            const volume = (volumeMultiplier * (i + 1)) / pairs.length;
            
            tickerMap.set(pair.symbol, {
              symbol: pair.symbol,
              priceChange: '0',
              priceChangePercent: '0',
              weightedAvgPrice: '50000',
              lastPrice: '50000',
              lastQty: '1',
              openPrice: '50000',
              highPrice: '51000',
              lowPrice: '49000',
              volume: '1000',
              quoteVolume: volume.toString(),
              openTime: Date.now() - 86400000,
              closeTime: Date.now(),
              firstId: 1,
              lastId: 1000,
              count: 1000,
            });
          }

          // Filter assets
          const filtered = scanner.filterByVolume(pairs, tickerMap);

          // Property: All filtered assets must have volume > threshold
          const allAboveThreshold = filtered.every(
            asset => asset.volume24h > VOLUME_THRESHOLD
          );

          return allAboveThreshold;
        }
      ),
      { numRuns: 100 }
    );
  },
});

// **Feature: autonomous-trading-cluster, Property 1: Volume filtering correctness**
Deno.test({
  name: 'Property 1: Volume filtering correctness - no assets below threshold are included',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    fc.assert(
      fc.property(
        // Generate pairs with specific volume ranges
        fc.tuple(
          // Assets below threshold
          fc.array(
            fc.record({
              symbol: fc.string({ minLength: 6, maxLength: 10 }).map(s => 'LOW' + s.toUpperCase()),
              volume: fc.integer({ min: 0, max: VOLUME_THRESHOLD }),
            }),
            { minLength: 5, maxLength: 20 }
          ),
          // Assets above threshold
          fc.array(
            fc.record({
              symbol: fc.string({ minLength: 6, maxLength: 10 }).map(s => 'HIGH' + s.toUpperCase()),
              volume: fc.integer({ min: VOLUME_THRESHOLD + 1, max: 200_000_000 }),
            }),
            { minLength: 5, maxLength: 20 }
          )
        ),
        ([lowVolumeAssets, highVolumeAssets]) => {
          // Create scanner instance
          const mockClient = new MockBinanceClient();
          const scanner = new AssetScanner(
            mockClient,
            MOCK_SUPABASE_URL,
            MOCK_SUPABASE_KEY,
            VOLUME_THRESHOLD
          );

          // Combine all assets
          const allAssets = [...lowVolumeAssets, ...highVolumeAssets];
          
          // Create futures pairs
          const pairs: BinanceFuturesPair[] = allAssets.map(asset => ({
            symbol: asset.symbol,
            pair: asset.symbol,
            contractType: 'PERPETUAL',
            deliveryDate: 0,
            onboardDate: Date.now(),
            status: 'TRADING',
            baseAsset: asset.symbol.replace('USDT', ''),
            quoteAsset: 'USDT',
            marginAsset: 'USDT',
            pricePrecision: 2,
            quantityPrecision: 3,
            baseAssetPrecision: 8,
            quotePrecision: 8,
          }));

          // Create ticker map
          const tickerMap = new Map<string, Binance24hrTicker>();
          for (const asset of allAssets) {
            tickerMap.set(asset.symbol, {
              symbol: asset.symbol,
              priceChange: '0',
              priceChangePercent: '0',
              weightedAvgPrice: '50000',
              lastPrice: '50000',
              lastQty: '1',
              openPrice: '50000',
              highPrice: '51000',
              lowPrice: '49000',
              volume: '1000',
              quoteVolume: asset.volume.toString(),
              openTime: Date.now() - 86400000,
              closeTime: Date.now(),
              firstId: 1,
              lastId: 1000,
              count: 1000,
            });
          }

          // Filter assets
          const filtered = scanner.filterByVolume(pairs, tickerMap);

          // Property 1: No low-volume assets should be in filtered results
          const noLowVolumeAssets = !filtered.some(asset =>
            lowVolumeAssets.some(low => low.symbol === asset.symbol)
          );

          // Property 2: All high-volume assets should be in filtered results
          const allHighVolumeIncluded = highVolumeAssets.every(high =>
            filtered.some(asset => asset.symbol === high.symbol)
          );

          return noLowVolumeAssets && allHighVolumeIncluded;
        }
      ),
      { numRuns: 100 }
    );
  },
});

// **Feature: autonomous-trading-cluster, Property 1: Volume filtering correctness**
Deno.test({
  name: 'Property 1: Volume filtering correctness - filtered results are sorted by volume descending',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            symbol: fc.string({ minLength: 6, maxLength: 10 }).map(s => s.toUpperCase() + 'USDT'),
            volume: fc.integer({ min: VOLUME_THRESHOLD + 1, max: 200_000_000 }),
          }),
          { minLength: 10, maxLength: 50 }
        ),
        (assets) => {
          // Create scanner instance
          const mockClient = new MockBinanceClient();
          const scanner = new AssetScanner(
            mockClient,
            MOCK_SUPABASE_URL,
            MOCK_SUPABASE_KEY,
            VOLUME_THRESHOLD
          );

          // Create futures pairs
          const pairs: BinanceFuturesPair[] = assets.map(asset => ({
            symbol: asset.symbol,
            pair: asset.symbol,
            contractType: 'PERPETUAL',
            deliveryDate: 0,
            onboardDate: Date.now(),
            status: 'TRADING',
            baseAsset: asset.symbol.replace('USDT', ''),
            quoteAsset: 'USDT',
            marginAsset: 'USDT',
            pricePrecision: 2,
            quantityPrecision: 3,
            baseAssetPrecision: 8,
            quotePrecision: 8,
          }));

          // Create ticker map
          const tickerMap = new Map<string, Binance24hrTicker>();
          for (const asset of assets) {
            tickerMap.set(asset.symbol, {
              symbol: asset.symbol,
              priceChange: '0',
              priceChangePercent: '0',
              weightedAvgPrice: '50000',
              lastPrice: '50000',
              lastQty: '1',
              openPrice: '50000',
              highPrice: '51000',
              lowPrice: '49000',
              volume: '1000',
              quoteVolume: asset.volume.toString(),
              openTime: Date.now() - 86400000,
              closeTime: Date.now(),
              firstId: 1,
              lastId: 1000,
              count: 1000,
            });
          }

          // Filter assets
          const filtered = scanner.filterByVolume(pairs, tickerMap);

          // Property: Results should be sorted by volume descending
          for (let i = 0; i < filtered.length - 1; i++) {
            if (filtered[i].volume24h < filtered[i + 1].volume24h) {
              return false;
            }
          }

          return true;
        }
      ),
      { numRuns: 100 }
    );
  },
});

// Unit test: Basic functionality
Deno.test({
  name: 'AssetScanner: filterByVolume - basic functionality',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const mockClient = new MockBinanceClient();
    const scanner = new AssetScanner(
      mockClient,
      MOCK_SUPABASE_URL,
      MOCK_SUPABASE_KEY,
      VOLUME_THRESHOLD
    );

    const pairs: BinanceFuturesPair[] = [
      {
        symbol: 'BTCUSDT',
        pair: 'BTCUSDT',
        contractType: 'PERPETUAL',
        deliveryDate: 0,
        onboardDate: Date.now(),
        status: 'TRADING',
        baseAsset: 'BTC',
        quoteAsset: 'USDT',
        marginAsset: 'USDT',
        pricePrecision: 2,
        quantityPrecision: 3,
        baseAssetPrecision: 8,
        quotePrecision: 8,
      },
      {
        symbol: 'ETHUSDT',
        pair: 'ETHUSDT',
        contractType: 'PERPETUAL',
        deliveryDate: 0,
        onboardDate: Date.now(),
        status: 'TRADING',
        baseAsset: 'ETH',
        quoteAsset: 'USDT',
        marginAsset: 'USDT',
        pricePrecision: 2,
        quantityPrecision: 3,
        baseAssetPrecision: 8,
        quotePrecision: 8,
      },
    ];

    const tickerMap = new Map<string, Binance24hrTicker>([
      [
        'BTCUSDT',
        {
          symbol: 'BTCUSDT',
          priceChange: '1000',
          priceChangePercent: '2.0',
          weightedAvgPrice: '50000',
          lastPrice: '51000',
          lastQty: '1',
          openPrice: '50000',
          highPrice: '52000',
          lowPrice: '49000',
          volume: '10000',
          quoteVolume: '100000000', // $100M - above threshold
          openTime: Date.now() - 86400000,
          closeTime: Date.now(),
          firstId: 1,
          lastId: 10000,
          count: 10000,
        },
      ],
      [
        'ETHUSDT',
        {
          symbol: 'ETHUSDT',
          priceChange: '50',
          priceChangePercent: '1.5',
          weightedAvgPrice: '3000',
          lastPrice: '3050',
          lastQty: '1',
          openPrice: '3000',
          highPrice: '3100',
          lowPrice: '2950',
          volume: '5000',
          quoteVolume: '10000000', // $10M - below threshold
          openTime: Date.now() - 86400000,
          closeTime: Date.now(),
          firstId: 1,
          lastId: 5000,
          count: 5000,
        },
      ],
    ]);

    const filtered = scanner.filterByVolume(pairs, tickerMap);

    // Should only include BTCUSDT (above threshold)
    assertEquals(filtered.length, 1);
    assertEquals(filtered[0].symbol, 'BTCUSDT');
    assertEquals(filtered[0].volume24h, 100_000_000);
    assertExists(filtered[0].scannedAt);
  },
});
