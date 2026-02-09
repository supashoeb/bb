import { assertEquals, assertExists } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import * as fc from 'fast-check';
import { ResearcherAgent } from './researcher-agent.ts';
import { GitHubClient } from './github-client.ts';
import { ResearchResult } from './types.ts';

// Mock Supabase URL and key for testing
const MOCK_SUPABASE_URL = 'https://test.supabase.co';
const MOCK_SUPABASE_KEY = 'test-key';

// Helper function to create a mocked agent
function createMockedAgent(): ResearcherAgent {
  const agent = new ResearcherAgent(
    MOCK_SUPABASE_URL,
    MOCK_SUPABASE_KEY
  );

  // Mock the supabase client to avoid resource leaks
  (agent as any).supabase = {
    from: () => ({
      insert: async () => ({ error: null }),
    }),
  };

  // Mock the logger to avoid resource leaks
  (agent as any).logger = {
    info: () => {},
    warning: () => {},
    error: () => {},
  };

  return agent;
}

/**
 * **Feature: autonomous-trading-cluster, Property 4: Researcher VETO on low commit activity**
 * **Validates: Requirements 2.2**
 * 
 * For any asset with weekly commits fewer than 5, the Researcher Agent should return a VETO decision.
 */
Deno.test({
  name: 'Property 4: Researcher VETO on low commit activity',
  sanitizeResources: false,
  sanitizeOps: false,
  async fn() {
    await fc.assert(
      fc.asyncProperty(
        // Generate commit counts below threshold (0-4)
        fc.integer({ min: 0, max: 4 }),
        fc.string({ minLength: 3, maxLength: 10 }).map(s => s.toUpperCase() + 'USDT'),
        async (commitCount, symbol) => {
          // Create a mocked agent
          const agent = createMockedAgent();

          // Create a mock GitHub client that returns the specified commit count
          const mockGitHubClient = {
            getCommitCount: async (_owner: string, _repo: string, _days: number) => {
              return commitCount;
            },
            parseRepoUrl: GitHubClient.parseRepoUrl,
          };

          // Create a mock Arkham client that returns null (no data)
          const mockArkhamClient = {
            isHighInflow: async (_symbol: string, _threshold: number) => {
              return null; // No data available
            },
          };

          // Replace clients with mocks
          (agent as any).githubClient = mockGitHubClient;
          (agent as any).arkhamClient = mockArkhamClient;

          // Mock the getGitHubRepo method to return a valid repo
          (agent as any).getGitHubRepo = async (_symbol: string) => {
            return 'bitcoin/bitcoin';
          };

          // Analyze the symbol
          const result = await agent.analyze(symbol);

          // Property: Should VETO when commits < 5
          assertEquals(
            result.decision,
            'VETO',
            `Expected VETO for ${commitCount} commits, but got ${result.decision}`
          );

          // Verify the reason mentions low development activity
          assertExists(result.reason);
          assertEquals(
            result.reason.toLowerCase().includes('low development') ||
            result.reason.toLowerCase().includes('commit'),
            true,
            `Expected reason to mention commits, got: ${result.reason}`
          );

          // Verify metadata includes commit count
          assertExists(result.metadata);
          assertEquals(
            result.metadata.weeklyCommits,
            commitCount,
            `Expected metadata to include commit count ${commitCount}`
          );
        }
      ),
      { numRuns: 100 }
    );
  }
});

/**
 * Test that commits >= 5 do NOT trigger VETO (assuming no other issues)
 */
Deno.test({
  name: 'Researcher: commits >= 5 should not VETO on commit count alone',
  sanitizeResources: false,
  sanitizeOps: false,
  async fn() {
    await fc.assert(
      fc.asyncProperty(
        // Generate commit counts at or above threshold (5-100)
        fc.integer({ min: 5, max: 100 }),
        fc.string({ minLength: 3, maxLength: 10 }).map(s => s.toUpperCase() + 'USDT'),
        async (commitCount, symbol) => {
          // Create a mocked agent
          const agent = createMockedAgent();

          // Create a mock GitHub client
          const mockGitHubClient = {
            getCommitCount: async (_owner: string, _repo: string, _days: number) => {
              return commitCount;
            },
            parseRepoUrl: GitHubClient.parseRepoUrl,
          };

          // Create a mock Arkham client that returns false (low inflow)
          const mockArkhamClient = {
            isHighInflow: async (_symbol: string, _threshold: number) => {
              return false; // Low inflow, should not VETO
            },
            getExchangeFlows: async (_symbol: string) => {
              return {
                symbol: _symbol,
                exchangeInflow: 100,
                exchangeOutflow: 100,
                netFlow: 0,
                circulatingSupply: 10000,
                inflowPercent: 0.5, // Below 1% threshold
                outflowPercent: 0.5,
                timestamp: Date.now(),
              };
            },
          };

          // Replace clients with mocks
          (agent as any).githubClient = mockGitHubClient;
          (agent as any).arkhamClient = mockArkhamClient;

          // Mock the getGitHubRepo method
          (agent as any).getGitHubRepo = async (_symbol: string) => {
            return 'bitcoin/bitcoin';
          };

          // Analyze the symbol
          const result = await agent.analyze(symbol);

          // Property: Should NOT VETO on commit count when >= 5 and inflow is low
          assertEquals(
            result.decision,
            'APPROVE',
            `Expected APPROVE for ${commitCount} commits, but got ${result.decision}: ${result.reason}`
          );

          // Verify metadata includes commit count
          assertExists(result.metadata);
          assertEquals(
            result.metadata.weeklyCommits,
            commitCount,
            `Expected metadata to include commit count ${commitCount}`
          );
        }
      ),
      { numRuns: 100 }
    );
  }
});

/**
 * Unit test: Verify commit threshold is 5
 */
Deno.test({
  name: 'Researcher: commit threshold is 5',
  sanitizeResources: false,
  sanitizeOps: false,
  fn() {
    const agent = createMockedAgent();
    assertEquals(agent.getCommitThreshold(), 5);
  }
});

/**
 * Unit test: Extract base asset from symbol
 */
Deno.test({
  name: 'Researcher: extract base asset from symbol',
  sanitizeResources: false,
  sanitizeOps: false,
  fn() {
    const agent = createMockedAgent();

    const testCases = [
      { input: 'BTCUSDT', expected: 'BTC' },
      { input: 'ETHUSDT', expected: 'ETH' },
      { input: 'SOLUSDC', expected: 'SOL' },
      { input: 'ADABUSD', expected: 'ADA' },
    ];

    for (const { input, expected } of testCases) {
      const result = (agent as any).extractBaseAsset(input);
      assertEquals(result, expected, `Failed to extract ${expected} from ${input}`);
    }
  }
});

/**
 * **Feature: autonomous-trading-cluster, Property 5: Researcher VETO on high exchange inflow**
 * **Validates: Requirements 2.4**
 * 
 * For any asset with exchange inflow exceeding 1% of circulating supply, the Researcher Agent should return a VETO decision.
 */
Deno.test({
  name: 'Property 5: Researcher VETO on high exchange inflow',
  sanitizeResources: false,
  sanitizeOps: false,
  async fn() {
    await fc.assert(
      fc.asyncProperty(
        // Generate inflow percentages above threshold (1.01% - 10%)
        fc.float({ min: Math.fround(1.01), max: Math.fround(10.0), noNaN: true }),
        fc.string({ minLength: 3, maxLength: 10 }).map(s => s.toUpperCase() + 'USDT'),
        async (inflowPercent, symbol) => {
          // Create a mocked agent
          const agent = createMockedAgent();

          // Create a mock GitHub client that returns sufficient commits
          const mockGitHubClient = {
            getCommitCount: async (_owner: string, _repo: string, _days: number) => {
              return 10; // Above threshold, should not VETO on commits
            },
            parseRepoUrl: GitHubClient.parseRepoUrl,
          };

          // Create a mock Arkham client that returns high inflow
          const mockArkhamClient = {
            isHighInflow: async (_symbol: string, _threshold: number) => {
              return inflowPercent > _threshold; // Should be true
            },
            getExchangeFlows: async (_symbol: string) => {
              return {
                symbol: _symbol,
                exchangeInflow: inflowPercent * 100, // Arbitrary value
                exchangeOutflow: 50,
                netFlow: inflowPercent * 100 - 50,
                circulatingSupply: 10000,
                inflowPercent: inflowPercent,
                outflowPercent: 0.5,
                timestamp: Date.now(),
              };
            },
          };

          // Replace clients with mocks
          (agent as any).githubClient = mockGitHubClient;
          (agent as any).arkhamClient = mockArkhamClient;

          // Mock the getGitHubRepo method
          (agent as any).getGitHubRepo = async (_symbol: string) => {
            return 'bitcoin/bitcoin';
          };

          // Analyze the symbol
          const result = await agent.analyze(symbol);

          // Property: Should VETO when inflow > 1%
          assertEquals(
            result.decision,
            'VETO',
            `Expected VETO for ${inflowPercent}% inflow, but got ${result.decision}`
          );

          // Verify the reason mentions high inflow
          assertExists(result.reason);
          assertEquals(
            result.reason.toLowerCase().includes('inflow') ||
            result.reason.toLowerCase().includes('exchange'),
            true,
            `Expected reason to mention inflow, got: ${result.reason}`
          );

          // Verify metadata includes inflow percent
          assertExists(result.metadata);
          assertExists(result.metadata.exchangeInflowPercent);
          assertEquals(
            result.metadata.exchangeInflowPercent,
            inflowPercent,
            `Expected metadata to include inflow percent ${inflowPercent}`
          );
        }
      ),
      { numRuns: 100 }
    );
  }
});

/**
 * Test that inflow <= 1% does NOT trigger VETO (assuming no other issues)
 */
Deno.test({
  name: 'Researcher: inflow <= 1% should not VETO on inflow alone',
  sanitizeResources: false,
  sanitizeOps: false,
  async fn() {
    await fc.assert(
      fc.asyncProperty(
        // Generate inflow percentages at or below threshold (0% - 1%)
        fc.float({ min: Math.fround(0), max: Math.fround(1.0), noNaN: true }),
        fc.string({ minLength: 3, maxLength: 10 }).map(s => s.toUpperCase() + 'USDT'),
        async (inflowPercent, symbol) => {
          // Create a mocked agent
          const agent = createMockedAgent();

          // Create a mock GitHub client that returns sufficient commits
          const mockGitHubClient = {
            getCommitCount: async (_owner: string, _repo: string, _days: number) => {
              return 10; // Above threshold, should not VETO on commits
            },
            parseRepoUrl: GitHubClient.parseRepoUrl,
          };

          // Create a mock Arkham client that returns low inflow
          const mockArkhamClient = {
            isHighInflow: async (_symbol: string, _threshold: number) => {
              return inflowPercent > _threshold; // Should be false
            },
            getExchangeFlows: async (_symbol: string) => {
              return {
                symbol: _symbol,
                exchangeInflow: inflowPercent * 100,
                exchangeOutflow: 50,
                netFlow: inflowPercent * 100 - 50,
                circulatingSupply: 10000,
                inflowPercent: inflowPercent,
                outflowPercent: 0.5,
                timestamp: Date.now(),
              };
            },
          };

          // Replace clients with mocks
          (agent as any).githubClient = mockGitHubClient;
          (agent as any).arkhamClient = mockArkhamClient;

          // Mock the getGitHubRepo method
          (agent as any).getGitHubRepo = async (_symbol: string) => {
            return 'bitcoin/bitcoin';
          };

          // Analyze the symbol
          const result = await agent.analyze(symbol);

          // Property: Should NOT VETO on inflow when <= 1% and commits are sufficient
          assertEquals(
            result.decision,
            'APPROVE',
            `Expected APPROVE for ${inflowPercent}% inflow, but got ${result.decision}: ${result.reason}`
          );

          // Verify metadata includes inflow percent
          assertExists(result.metadata);
          assertExists(result.metadata.exchangeInflowPercent);
        }
      ),
      { numRuns: 100 }
    );
  }
});

/**
 * Unit test: Verify inflow threshold is 1.0%
 */
Deno.test({
  name: 'Researcher: inflow threshold is 1.0%',
  sanitizeResources: false,
  sanitizeOps: false,
  fn() {
    const agent = createMockedAgent();
    assertEquals(agent.getInflowThreshold(), 1.0);
  }
});
