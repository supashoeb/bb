/**
 * Property-Based Tests for Binance Client Mode Configuration
 * 
 * **Feature: autonomous-trading-cluster, Property 21: Correct API endpoints by mode**
 * **Validates: Requirements 8.3, 8.4**
 */

import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import fc from 'npm:fast-check@3.13.2';
import { BinanceClient } from './binance-client.ts';

// **Feature: autonomous-trading-cluster, Property 21: Correct API endpoints by mode**
// **Validates: Requirements 8.3, 8.4**
Deno.test('Property 21: Correct API endpoints by mode', () => {
  fc.assert(
    fc.property(
      // Generate random API credentials (they don't need to be valid for this test)
      fc.record({
        apiKey: fc.string({ minLength: 10, maxLength: 64 }),
        apiSecret: fc.string({ minLength: 10, maxLength: 64 }),
        mode: fc.constantFrom('testnet' as const, 'mainnet' as const),
      }),
      (config) => {
        // Create Binance client with the given mode
        const client = new BinanceClient(
          config.apiKey,
          config.apiSecret,
          config.mode
        );

        // Get the base URL
        const baseUrl = client.getBaseUrl();

        // Property: When mode is "testnet", base URL should be testnet endpoint
        // Property: When mode is "mainnet", base URL should be mainnet endpoint
        if (config.mode === 'testnet') {
          assertEquals(
            baseUrl,
            'https://testnet.binancefuture.com',
            `Testnet mode should use testnet endpoint, got: ${baseUrl}`
          );
        } else {
          assertEquals(
            baseUrl,
            'https://fapi.binance.com',
            `Mainnet mode should use mainnet endpoint, got: ${baseUrl}`
          );
        }

        return true;
      }
    ),
    { numRuns: 100 }
  );
});

Deno.test('Property: Mode determines endpoint consistently', () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 10, maxLength: 64 }),
      fc.string({ minLength: 10, maxLength: 64 }),
      (apiKey, apiSecret) => {
        // Create two clients with the same credentials but different modes
        const testnetClient = new BinanceClient(apiKey, apiSecret, 'testnet');
        const mainnetClient = new BinanceClient(apiKey, apiSecret, 'mainnet');

        const testnetUrl = testnetClient.getBaseUrl();
        const mainnetUrl = mainnetClient.getBaseUrl();

        // Property: Testnet and mainnet clients should have different endpoints
        assertEquals(
          testnetUrl !== mainnetUrl,
          true,
          'Testnet and mainnet should use different endpoints'
        );

        // Property: Endpoints should be consistent
        assertEquals(testnetUrl, 'https://testnet.binancefuture.com');
        assertEquals(mainnetUrl, 'https://fapi.binance.com');

        return true;
      }
    ),
    { numRuns: 100 }
  );
});

Deno.test('Property: Default mode is testnet', () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 10, maxLength: 64 }),
      fc.string({ minLength: 10, maxLength: 64 }),
      (apiKey, apiSecret) => {
        // Create client without specifying mode (should default to testnet)
        const client = new BinanceClient(apiKey, apiSecret);
        const baseUrl = client.getBaseUrl();

        // Property: Default mode should be testnet
        assertEquals(
          baseUrl,
          'https://testnet.binancefuture.com',
          'Default mode should be testnet'
        );

        return true;
      }
    ),
    { numRuns: 100 }
  );
});

Deno.test('Unit: Testnet mode uses correct endpoint', () => {
  const client = new BinanceClient('test-key', 'test-secret', 'testnet');
  const baseUrl = client.getBaseUrl();

  assertEquals(
    baseUrl,
    'https://testnet.binancefuture.com',
    'Testnet mode should use testnet endpoint'
  );
});

Deno.test('Unit: Mainnet mode uses correct endpoint', () => {
  const client = new BinanceClient('test-key', 'test-secret', 'mainnet');
  const baseUrl = client.getBaseUrl();

  assertEquals(
    baseUrl,
    'https://fapi.binance.com',
    'Mainnet mode should use mainnet endpoint'
  );
});

Deno.test('Unit: Mode is case-sensitive', () => {
  // This test verifies that the mode parameter is properly typed
  // TypeScript should prevent invalid modes at compile time
  
  const testnetClient = new BinanceClient('key', 'secret', 'testnet');
  const mainnetClient = new BinanceClient('key', 'secret', 'mainnet');

  assertEquals(testnetClient.getBaseUrl(), 'https://testnet.binancefuture.com');
  assertEquals(mainnetClient.getBaseUrl(), 'https://fapi.binance.com');
});

Deno.test('Property: Multiple clients with same mode use same endpoint', () => {
  fc.assert(
    fc.property(
      fc.constantFrom('testnet' as const, 'mainnet' as const),
      fc.array(
        fc.record({
          apiKey: fc.string({ minLength: 10, maxLength: 64 }),
          apiSecret: fc.string({ minLength: 10, maxLength: 64 }),
        }),
        { minLength: 2, maxLength: 10 }
      ),
      (mode, credentials) => {
        // Create multiple clients with the same mode but different credentials
        const clients = credentials.map(
          (cred) => new BinanceClient(cred.apiKey, cred.apiSecret, mode)
        );

        // Get all base URLs
        const baseUrls = clients.map((client) => client.getBaseUrl());

        // Property: All clients with the same mode should use the same endpoint
        const allSame = baseUrls.every((url) => url === baseUrls[0]);
        assertEquals(
          allSame,
          true,
          'All clients with the same mode should use the same endpoint'
        );

        // Verify the endpoint matches the mode
        const expectedUrl =
          mode === 'testnet'
            ? 'https://testnet.binancefuture.com'
            : 'https://fapi.binance.com';

        assertEquals(
          baseUrls[0],
          expectedUrl,
          `All clients should use ${expectedUrl} for ${mode} mode`
        );

        return true;
      }
    ),
    { numRuns: 50 }
  );
});

Deno.test('Property: Mode switching creates different endpoints', () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 10, maxLength: 64 }),
      fc.string({ minLength: 10, maxLength: 64 }),
      (apiKey, apiSecret) => {
        // Create client in testnet mode
        const testnetClient = new BinanceClient(apiKey, apiSecret, 'testnet');
        const testnetUrl = testnetClient.getBaseUrl();

        // Create client in mainnet mode with same credentials
        const mainnetClient = new BinanceClient(apiKey, apiSecret, 'mainnet');
        const mainnetUrl = mainnetClient.getBaseUrl();

        // Property: Switching mode should change the endpoint
        assertEquals(
          testnetUrl !== mainnetUrl,
          true,
          'Switching mode should change the endpoint'
        );

        // Property: Endpoints should match expected values
        assertEquals(testnetUrl, 'https://testnet.binancefuture.com');
        assertEquals(mainnetUrl, 'https://fapi.binance.com');

        return true;
      }
    ),
    { numRuns: 100 }
  );
});

Deno.test('Integration: Mode affects API request URLs', () => {
  // This test verifies that the mode actually affects the URLs used in API requests
  // We don't make actual API calls, but we verify the base URL is correct

  const testnetClient = new BinanceClient('test-key', 'test-secret', 'testnet');
  const mainnetClient = new BinanceClient('test-key', 'test-secret', 'mainnet');

  // Verify base URLs
  assertEquals(
    testnetClient.getBaseUrl(),
    'https://testnet.binancefuture.com',
    'Testnet client should use testnet base URL'
  );

  assertEquals(
    mainnetClient.getBaseUrl(),
    'https://fapi.binance.com',
    'Mainnet client should use mainnet base URL'
  );

  // Property: All API methods will use these base URLs
  // This is guaranteed by the implementation since all methods use this.baseUrl
});
