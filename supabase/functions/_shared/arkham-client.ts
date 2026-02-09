import { ArkhamFlowData } from './types.ts';
import { CircuitBreaker, withRetry, createApiError } from './error-handling.ts';

/**
 * Arkham API client with graceful degradation
 * 
 * Requirements:
 * - 2.3: Query Arkham API for on-chain flow data
 * - Graceful degradation when API unavailable
 * - Rate limit: 100 requests/minute
 */
export class ArkhamClient {
  private readonly baseUrl = 'https://api.arkhamintelligence.com/v1';
  private readonly circuitBreaker: CircuitBreaker;
  private readonly cache: Map<string, CacheEntry<any>>;
  private readonly cacheTtlMs: number = 60 * 60 * 1000; // 1 hour

  constructor(private readonly apiKey?: string) {
    this.circuitBreaker = new CircuitBreaker('arkham-api', 3, 120000); // More lenient for optional service
    this.cache = new Map();
  }

  /**
   * Get exchange flow data for a token
   * Returns null if service is unavailable (graceful degradation)
   * 
   * @param symbol - Token symbol (e.g., 'BTC', 'ETH')
   * @param timeframe - Timeframe in hours (default: 24)
   * @returns Flow data or null if unavailable
   */
  async getExchangeFlows(
    symbol: string,
    timeframe: number = 24
  ): Promise<ArkhamFlowData | null> {
    const cacheKey = `flows:${symbol}:${timeframe}h`;
    
    // Check cache first
    const cached = this.getFromCache<ArkhamFlowData>(cacheKey);
    if (cached) {
      console.log(`Cache hit for ${cacheKey}`);
      return cached;
    }

    // If no API key, return null (graceful degradation)
    if (!this.apiKey) {
      console.warn('Arkham API key not configured, skipping on-chain flow analysis');
      return null;
    }

    try {
      const flowData = await this.circuitBreaker.execute(async () => {
        return await withRetry(async () => {
          const url = `${this.baseUrl}/flows/${symbol}?timeframe=${timeframe}h`;
          const response = await this.fetch(url);
          
          if (!response.ok) {
            // For 404 or other client errors, return null (graceful degradation)
            if (response.status >= 400 && response.status < 500) {
              console.warn(
                `Arkham API returned ${response.status} for ${symbol}, ` +
                `proceeding without on-chain data`
              );
              return null;
            }

            throw createApiError(
              'ARKHAM_API_ERROR',
              `Arkham API returned ${response.status}: ${response.statusText}`,
              response.status,
              { symbol, timeframe }
            );
          }

          const data = await response.json();
          return this.transformFlowData(symbol, data);
        }, 2, 2000); // Fewer retries for optional service
      });

      // Cache the result if we got data
      if (flowData) {
        this.setCache(cacheKey, flowData);
      }

      return flowData;
    } catch (error) {
      // Graceful degradation: log error but return null instead of throwing
      console.warn(
        `Arkham API unavailable for ${symbol}, proceeding without on-chain data:`,
        error
      );
      return null;
    }
  }

  /**
   * Check if exchange inflow exceeds threshold
   * 
   * @param symbol - Token symbol
   * @param thresholdPercent - Threshold as percentage of circulating supply (default: 1.0)
   * @returns True if inflow exceeds threshold, false otherwise, null if data unavailable
   */
  async isHighInflow(
    symbol: string,
    thresholdPercent: number = 1.0
  ): Promise<boolean | null> {
    const flowData = await this.getExchangeFlows(symbol);
    
    if (!flowData) {
      return null; // Data unavailable
    }

    return flowData.inflowPercent > thresholdPercent;
  }

  /**
   * Get net flow (inflow - outflow) as percentage of circulating supply
   * 
   * @param symbol - Token symbol
   * @returns Net flow percentage or null if unavailable
   */
  async getNetFlowPercent(symbol: string): Promise<number | null> {
    const flowData = await this.getExchangeFlows(symbol);
    
    if (!flowData) {
      return null;
    }

    return flowData.inflowPercent - flowData.outflowPercent;
  }

  /**
   * Transform raw API response to ArkhamFlowData
   * This is a placeholder - actual transformation depends on Arkham's API structure
   */
  private transformFlowData(symbol: string, data: any): ArkhamFlowData {
    // Note: This transformation is based on assumed API structure
    // Actual implementation would need to match Arkham's real API response format
    return {
      symbol,
      exchangeInflow: data.inflow || 0,
      exchangeOutflow: data.outflow || 0,
      netFlow: (data.inflow || 0) - (data.outflow || 0),
      circulatingSupply: data.circulating_supply || 0,
      inflowPercent: data.inflow_percent || 0,
      outflowPercent: data.outflow_percent || 0,
      timestamp: data.timestamp || Date.now(),
    };
  }

  /**
   * Make authenticated fetch request
   */
  private async fetch(url: string): Promise<Response> {
    const headers: HeadersInit = {
      'Accept': 'application/json',
      'User-Agent': 'Sovereign-Infinity-Trading-Bot',
    };

    // Add authentication if API key is provided
    if (this.apiKey) {
      headers['X-API-Key'] = this.apiKey;
    }

    return await fetch(url, { headers });
  }

  /**
   * Get value from cache if not expired
   */
  private getFromCache<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) {
      return null;
    }

    const now = Date.now();
    if (now - entry.timestamp > this.cacheTtlMs) {
      // Cache expired
      this.cache.delete(key);
      return null;
    }

    return entry.value as T;
  }

  /**
   * Set value in cache with current timestamp
   */
  private setCache<T>(key: string, value: T): void {
    this.cache.set(key, {
      value,
      timestamp: Date.now(),
    });
  }

  /**
   * Clear all cached data
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get circuit breaker state for monitoring
   */
  getCircuitBreakerState() {
    return this.circuitBreaker.getState();
  }

  /**
   * Check if the client is configured and available
   */
  isAvailable(): boolean {
    return !!this.apiKey && !this.circuitBreaker.getState().isOpen;
  }
}

/**
 * Cache entry with timestamp
 */
interface CacheEntry<T> {
  value: T;
  timestamp: number;
}
