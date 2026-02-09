import {
  BinanceFuturesPair,
  Binance24hrTicker,
  BinanceKline,
  BinanceAccountInfo,
  BinanceOrderResponse,
  ApiError,
} from './types.ts';
import { withRetry, CircuitBreaker, createApiError } from './error-handling.ts';

/**
 * Binance API Client for Futures trading
 * Supports both testnet and mainnet endpoints
 */
export class BinanceClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly circuitBreaker: CircuitBreaker;

  // API endpoints
  private static readonly MAINNET_URL = 'https://fapi.binance.com';
  private static readonly TESTNET_URL = 'https://testnet.binancefuture.com';

  constructor(
    apiKey: string,
    apiSecret: string,
    mode: 'testnet' | 'mainnet' = 'testnet'
  ) {
    this.apiKey = apiKey;
    this.apiSecret = apiSecret;
    this.baseUrl = mode === 'mainnet' 
      ? BinanceClient.MAINNET_URL 
      : BinanceClient.TESTNET_URL;
    this.circuitBreaker = new CircuitBreaker('binance-api', 5, 60000);
  }

  /**
   * Get all USDT futures pairs from Binance
   */
  async getFuturesPairs(): Promise<BinanceFuturesPair[]> {
    return this.circuitBreaker.execute(async () => {
      return withRetry(async () => {
        const response = await fetch(`${this.baseUrl}/fapi/v1/exchangeInfo`);
        
        if (!response.ok) {
          throw createApiError(
            'BINANCE_API_ERROR',
            `Failed to fetch futures pairs: ${response.statusText}`,
            response.status
          );
        }

        const data = await response.json();
        
        // Filter for USDT pairs only
        const usdtPairs = data.symbols.filter(
          (symbol: BinanceFuturesPair) => 
            symbol.quoteAsset === 'USDT' && 
            symbol.status === 'TRADING'
        );

        return usdtPairs;
      });
    });
  }

  /**
   * Get 24-hour ticker data for all symbols
   */
  async get24hrTickers(): Promise<Binance24hrTicker[]> {
    return this.circuitBreaker.execute(async () => {
      return withRetry(async () => {
        const response = await fetch(`${this.baseUrl}/fapi/v1/ticker/24hr`);
        
        if (!response.ok) {
          throw createApiError(
            'BINANCE_API_ERROR',
            `Failed to fetch 24hr tickers: ${response.statusText}`,
            response.status
          );
        }

        const data = await response.json();
        return data;
      });
    });
  }

  /**
   * Get 24-hour ticker data for a specific symbol
   */
  async get24hrTicker(symbol: string): Promise<Binance24hrTicker> {
    return this.circuitBreaker.execute(async () => {
      return withRetry(async () => {
        const response = await fetch(
          `${this.baseUrl}/fapi/v1/ticker/24hr?symbol=${symbol}`
        );
        
        if (!response.ok) {
          throw createApiError(
            'BINANCE_API_ERROR',
            `Failed to fetch 24hr ticker for ${symbol}: ${response.statusText}`,
            response.status
          );
        }

        const data = await response.json();
        return data;
      });
    });
  }

  /**
   * Get current price for a symbol
   */
  async getCurrentPrice(symbol: string): Promise<number> {
    return this.circuitBreaker.execute(async () => {
      return withRetry(async () => {
        const response = await fetch(
          `${this.baseUrl}/fapi/v1/ticker/price?symbol=${symbol}`
        );
        
        if (!response.ok) {
          throw createApiError(
            'BINANCE_API_ERROR',
            `Failed to fetch current price for ${symbol}: ${response.statusText}`,
            response.status
          );
        }

        const data = await response.json();
        return parseFloat(data.price);
      });
    });
  }

  /**
   * Get kline/candlestick data for a symbol
   */
  async getKlines(
    symbol: string,
    interval: '1m' | '5m' | '15m' | '1h' | '4h' | '1d',
    limit: number = 500
  ): Promise<BinanceKline[]> {
    return this.circuitBreaker.execute(async () => {
      return withRetry(async () => {
        const response = await fetch(
          `${this.baseUrl}/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`
        );
        
        if (!response.ok) {
          throw createApiError(
            'BINANCE_API_ERROR',
            `Failed to fetch klines for ${symbol}: ${response.statusText}`,
            response.status
          );
        }

        const data = await response.json();
        
        // Transform array format to object format
        return data.map((k: any[]) => ({
          openTime: k[0],
          open: k[1],
          high: k[2],
          low: k[3],
          close: k[4],
          volume: k[5],
          closeTime: k[6],
          quoteAssetVolume: k[7],
          numberOfTrades: k[8],
          takerBuyBaseAssetVolume: k[9],
          takerBuyQuoteAssetVolume: k[10],
          ignore: k[11],
        }));
      });
    });
  }

  /**
   * Get account information (requires authentication)
   */
  async getAccountInfo(): Promise<BinanceAccountInfo> {
    return this.circuitBreaker.execute(async () => {
      return withRetry(async () => {
        const timestamp = Date.now();
        const queryString = `timestamp=${timestamp}`;
        const signature = await this.sign(queryString);
        
        const response = await fetch(
          `${this.baseUrl}/fapi/v2/account?${queryString}&signature=${signature}`,
          {
            headers: {
              'X-MBX-APIKEY': this.apiKey,
            },
          }
        );
        
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw createApiError(
            'BINANCE_AUTH_ERROR',
            `Failed to fetch account info: ${response.statusText}`,
            response.status,
            errorData
          );
        }

        const data = await response.json();
        return data;
      });
    });
  }

  /**
   * Place a new order (requires authentication)
   */
  async placeOrder(params: {
    symbol: string;
    side: 'BUY' | 'SELL';
    type: 'LIMIT' | 'MARKET' | 'STOP' | 'STOP_MARKET' | 'TAKE_PROFIT' | 'TAKE_PROFIT_MARKET';
    quantity: number;
    price?: number;
    timeInForce?: 'GTC' | 'IOC' | 'FOK';
    reduceOnly?: boolean;
    closePosition?: boolean;
    positionSide?: 'BOTH' | 'LONG' | 'SHORT';
    stopPrice?: number;
    workingType?: 'MARK_PRICE' | 'CONTRACT_PRICE';
  }): Promise<BinanceOrderResponse> {
    return this.circuitBreaker.execute(async () => {
      return withRetry(async () => {
        const timestamp = Date.now();
        
        // Build query parameters
        const queryParams: Record<string, string> = {
          symbol: params.symbol,
          side: params.side,
          type: params.type,
          quantity: params.quantity.toString(),
          timestamp: timestamp.toString(),
        };

        if (params.price !== undefined) {
          queryParams.price = params.price.toString();
        }
        if (params.timeInForce) {
          queryParams.timeInForce = params.timeInForce;
        }
        if (params.reduceOnly !== undefined) {
          queryParams.reduceOnly = params.reduceOnly.toString();
        }
        if (params.closePosition !== undefined) {
          queryParams.closePosition = params.closePosition.toString();
        }
        if (params.positionSide) {
          queryParams.positionSide = params.positionSide;
        }
        if (params.stopPrice !== undefined) {
          queryParams.stopPrice = params.stopPrice.toString();
        }
        if (params.workingType) {
          queryParams.workingType = params.workingType;
        }

        const queryString = new URLSearchParams(queryParams).toString();
        const signature = await this.sign(queryString);
        
        const response = await fetch(
          `${this.baseUrl}/fapi/v1/order?${queryString}&signature=${signature}`,
          {
            method: 'POST',
            headers: {
              'X-MBX-APIKEY': this.apiKey,
            },
          }
        );
        
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw createApiError(
            'BINANCE_ORDER_ERROR',
            `Failed to place order: ${response.statusText}`,
            response.status,
            errorData
          );
        }

        const data = await response.json();
        return data;
      });
    });
  }

  /**
   * Set leverage for a symbol (requires authentication)
   */
  async setLeverage(symbol: string, leverage: number): Promise<void> {
    return this.circuitBreaker.execute(async () => {
      return withRetry(async () => {
        const timestamp = Date.now();
        const queryString = `symbol=${symbol}&leverage=${leverage}&timestamp=${timestamp}`;
        const signature = await this.sign(queryString);
        
        const response = await fetch(
          `${this.baseUrl}/fapi/v1/leverage?${queryString}&signature=${signature}`,
          {
            method: 'POST',
            headers: {
              'X-MBX-APIKEY': this.apiKey,
            },
          }
        );
        
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw createApiError(
            'BINANCE_LEVERAGE_ERROR',
            `Failed to set leverage for ${symbol}: ${response.statusText}`,
            response.status,
            errorData
          );
        }
      });
    });
  }

  /**
   * Set margin type (ISOLATED or CROSSED) for a symbol
   */
  async setMarginType(symbol: string, marginType: 'ISOLATED' | 'CROSSED'): Promise<void> {
    return this.circuitBreaker.execute(async () => {
      return withRetry(async () => {
        const timestamp = Date.now();
        const queryString = `symbol=${symbol}&marginType=${marginType}&timestamp=${timestamp}`;
        const signature = await this.sign(queryString);
        
        const response = await fetch(
          `${this.baseUrl}/fapi/v1/marginType?${queryString}&signature=${signature}`,
          {
            method: 'POST',
            headers: {
              'X-MBX-APIKEY': this.apiKey,
            },
          }
        );
        
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          
          // Margin type already set is not an error
          if (errorData.code === -4046) {
            return;
          }
          
          throw createApiError(
            'BINANCE_MARGIN_ERROR',
            `Failed to set margin type for ${symbol}: ${response.statusText}`,
            response.status,
            errorData
          );
        }
      });
    });
  }

  /**
   * Sign a query string with HMAC SHA256
   */
  private async sign(queryString: string): Promise<string> {
    const encoder = new TextEncoder();
    const keyData = encoder.encode(this.apiSecret);
    const messageData = encoder.encode(queryString);

    const key = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const signature = await crypto.subtle.sign('HMAC', key, messageData);
    
    // Convert to hex string
    return Array.from(new Uint8Array(signature))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  /**
   * Get the current base URL (for testing/debugging)
   */
  getBaseUrl(): string {
    return this.baseUrl;
  }

  /**
   * Get circuit breaker state (for monitoring)
   */
  getCircuitBreakerState() {
    return this.circuitBreaker.getState();
  }
}

/**
 * Create a Binance client from Supabase Vault secrets
 */
export async function createBinanceClientFromVault(
  mode: 'testnet' | 'mainnet'
): Promise<BinanceClient> {
  // In Supabase Edge Functions, secrets are available via Deno.env
  const apiKey = mode === 'mainnet'
    ? Deno.env.get('BINANCE_API_KEY')
    : Deno.env.get('BINANCE_TESTNET_API_KEY');
    
  const apiSecret = mode === 'mainnet'
    ? Deno.env.get('BINANCE_API_SECRET')
    : Deno.env.get('BINANCE_TESTNET_API_SECRET');

  if (!apiKey || !apiSecret) {
    throw new Error(
      `Missing Binance API credentials for ${mode} mode. ` +
      `Please set BINANCE_${mode.toUpperCase()}_API_KEY and ` +
      `BINANCE_${mode.toUpperCase()}_API_SECRET in Supabase Vault.`
    );
  }

  return new BinanceClient(apiKey, apiSecret, mode);
}
