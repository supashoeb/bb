import { BinanceClient } from './binance-client.ts';
import { Asset, Binance24hrTicker, BinanceFuturesPair } from './types.ts';
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { createLogger, Logger } from './logging.ts';

/**
 * Asset Scanner - Discovers and filters tradeable assets from Binance
 */
export class AssetScanner {
  private readonly binanceClient: BinanceClient;
  private readonly supabase: SupabaseClient;
  private readonly logger: Logger;
  private readonly volumeThreshold: number;

  constructor(
    binanceClient: BinanceClient,
    supabaseUrl: string,
    supabaseKey: string,
    volumeThreshold: number = 50_000_000 // $50M default
  ) {
    this.binanceClient = binanceClient;
    this.supabase = createClient(supabaseUrl, supabaseKey);
    this.logger = createLogger('asset-scanner');
    this.volumeThreshold = volumeThreshold;
  }

  /**
   * Scan assets from Binance and filter by volume threshold
   * Returns filtered assets that meet the volume criteria
   */
  async scanAssets(): Promise<Asset[]> {
    try {
      this.logger.info('Starting asset scan', {
        volumeThreshold: this.volumeThreshold,
      });

      // Fetch all USDT futures pairs
      const futuresPairs = await this.binanceClient.getFuturesPairs();
      this.logger.info(`Fetched ${futuresPairs.length} futures pairs`);

      // Fetch 24-hour ticker data for all symbols
      const tickers = await this.binanceClient.get24hrTickers();
      this.logger.info(`Fetched ${tickers.length} 24hr tickers`);

      // Create a map of symbol -> ticker for quick lookup
      const tickerMap = new Map<string, Binance24hrTicker>();
      for (const ticker of tickers) {
        tickerMap.set(ticker.symbol, ticker);
      }

      // Filter assets by volume threshold
      const filteredAssets = this.filterByVolume(futuresPairs, tickerMap);
      
      this.logger.info(
        `Filtered to ${filteredAssets.length} assets above $${this.volumeThreshold.toLocaleString()} volume`
      );

      // Persist filtered assets to database
      await this.persistAssets(filteredAssets);

      return filteredAssets;
    } catch (error) {
      this.logger.error('Asset scan failed', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw error;
    }
  }

  /**
   * Filter assets by 24-hour volume threshold
   * 
   * @param pairs - List of Binance futures pairs
   * @param tickerMap - Map of symbol to 24hr ticker data
   * @returns Filtered list of assets meeting volume criteria
   */
  filterByVolume(
    pairs: BinanceFuturesPair[],
    tickerMap: Map<string, Binance24hrTicker>
  ): Asset[] {
    const scannedAt = new Date();
    const filteredAssets: Asset[] = [];

    for (const pair of pairs) {
      const ticker = tickerMap.get(pair.symbol);
      
      if (!ticker) {
        continue;
      }

      // Calculate 24-hour volume in USD (quoteVolume is in USDT)
      const volume24h = parseFloat(ticker.quoteVolume);
      const lastPrice = parseFloat(ticker.lastPrice);

      // Only include assets with volume above threshold
      if (volume24h > this.volumeThreshold) {
        filteredAssets.push({
          symbol: pair.symbol,
          volume24h,
          lastPrice,
          scannedAt,
        });
      }
    }

    // Sort by volume descending
    filteredAssets.sort((a, b) => b.volume24h - a.volume24h);

    return filteredAssets;
  }

  /**
   * Persist filtered assets to the database
   * 
   * @param assets - List of assets to persist
   */
  async persistAssets(assets: Asset[]): Promise<void> {
    if (assets.length === 0) {
      this.logger.warning('No assets to persist');
      return;
    }

    try {
      // Transform assets to database format
      const dbAssets = assets.map(asset => ({
        symbol: asset.symbol,
        volume_24h: asset.volume24h,
        last_price: asset.lastPrice,
        scanned_at: asset.scannedAt.toISOString(),
      }));

      // Insert assets into database
      const { error } = await this.supabase
        .from('assets')
        .insert(dbAssets);

      if (error) {
        throw new Error(`Failed to persist assets: ${error.message}`);
      }

      this.logger.info(`Successfully persisted ${assets.length} assets to database`);
    } catch (error) {
      this.logger.error('Failed to persist assets', {
        error: error instanceof Error ? error.message : String(error),
        assetCount: assets.length,
      });
      throw error;
    }
  }

  /**
   * Get the most recent scan results from the database
   * 
   * @param limit - Maximum number of assets to return
   * @returns List of most recently scanned assets
   */
  async getRecentAssets(limit: number = 100): Promise<Asset[]> {
    try {
      const { data, error } = await this.supabase
        .from('assets')
        .select('*')
        .order('scanned_at', { ascending: false })
        .limit(limit);

      if (error) {
        throw new Error(`Failed to fetch recent assets: ${error.message}`);
      }

      if (!data) {
        return [];
      }

      // Transform database format to Asset type
      return data.map(row => ({
        symbol: row.symbol,
        volume24h: row.volume_24h,
        lastPrice: row.last_price,
        scannedAt: new Date(row.scanned_at),
      }));
    } catch (error) {
      this.logger.error('Failed to fetch recent assets', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get assets from the most recent scan timestamp
   * 
   * @returns List of assets from the latest scan
   */
  async getLatestScanAssets(): Promise<Asset[]> {
    try {
      // First, get the most recent scan timestamp
      const { data: latestScan, error: scanError } = await this.supabase
        .from('assets')
        .select('scanned_at')
        .order('scanned_at', { ascending: false })
        .limit(1)
        .single();

      if (scanError || !latestScan) {
        return [];
      }

      // Then get all assets from that scan
      const { data, error } = await this.supabase
        .from('assets')
        .select('*')
        .eq('scanned_at', latestScan.scanned_at)
        .order('volume_24h', { ascending: false });

      if (error) {
        throw new Error(`Failed to fetch latest scan assets: ${error.message}`);
      }

      if (!data) {
        return [];
      }

      // Transform database format to Asset type
      return data.map(row => ({
        symbol: row.symbol,
        volume24h: row.volume_24h,
        lastPrice: row.last_price,
        scannedAt: new Date(row.scanned_at),
      }));
    } catch (error) {
      this.logger.error('Failed to fetch latest scan assets', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}

/**
 * Create an AssetScanner instance from environment configuration
 */
export function createAssetScanner(
  binanceClient: BinanceClient,
  supabaseUrl: string,
  supabaseKey: string
): AssetScanner {
  const volumeThreshold = parseFloat(
    Deno.env.get('VOLUME_THRESHOLD') || '50000000'
  );

  return new AssetScanner(
    binanceClient,
    supabaseUrl,
    supabaseKey,
    volumeThreshold
  );
}
