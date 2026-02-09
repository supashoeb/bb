import { assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { BaseAgent } from './base-agent.ts';
import { AgentResult } from './types.ts';

// Mock agent for testing that doesn't persist logs
class MockAgent extends BaseAgent {
  private shouldFail: boolean;
  private delayMs: number;

  constructor(
    agentName: string,
    supabaseUrl: string,
    supabaseKey: string,
    shouldFail = false,
    delayMs = 0
  ) {
    super(agentName, supabaseUrl, supabaseKey);
    this.shouldFail = shouldFail;
    this.delayMs = delayMs;
  }

  async analyze(symbol: string, context?: Record<string, any>): Promise<AgentResult> {
    // Simulate processing delay
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }

    if (this.shouldFail) {
      throw new Error('Mock agent analysis failed');
    }

    return {
      decision: 'APPROVE',
      reason: `Mock analysis for ${symbol}`,
      metadata: { symbol, context },
    };
  }

  // Override log to avoid database calls in tests
  override async log(): Promise<void> {
    // No-op for testing
  }
}

// Test configuration
const MOCK_SUPABASE_URL = 'https://mock.supabase.co';
const MOCK_SUPABASE_KEY = 'mock-key';

Deno.test({
  name: 'BaseAgent: getName returns agent name',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const agent = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    assertEquals(agent.getName(), 'test-agent');
  },
});

Deno.test({
  name: 'BaseAgent: getTimeout returns default timeout',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const agent = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    assertEquals(agent.getTimeout(), 10000);
  },
});

Deno.test({
  name: 'BaseAgent: decide returns APPROVE for successful analysis',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: async () => {
    const agent = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const result = await agent.decide('BTCUSDT');
    
    assertEquals(result.decision, 'APPROVE');
    assertEquals(result.reason, 'Mock analysis for BTCUSDT');
  },
});

Deno.test({
  name: 'BaseAgent: decide returns VETO on analysis failure',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: async () => {
    const agent = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY, true);
    const result = await agent.decide('BTCUSDT');
    
    assertEquals(result.decision, 'VETO');
    assertEquals(result.reason?.includes('Mock agent analysis failed'), true);
  },
});

Deno.test({
  name: 'BaseAgent: decide times out after 10 seconds',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: async () => {
    // Create agent that takes longer than timeout
    const agent = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY, false, 11000);
    const result = await agent.decide('BTCUSDT');
    
    assertEquals(result.decision, 'VETO');
    assertEquals(result.reason?.includes('timed out'), true);
  },
});

Deno.test({
  name: 'BaseAgent: decide completes before timeout',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: async () => {
    // Create agent that completes within timeout
    const agent = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY, false, 100);
    const result = await agent.decide('BTCUSDT');
    
    assertEquals(result.decision, 'APPROVE');
  },
});

Deno.test({
  name: 'BaseAgent: decide passes context to analyze',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: async () => {
    const agent = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const context = { testKey: 'testValue' };
    const result = await agent.decide('BTCUSDT', context);
    
    assertEquals(result.metadata?.context, context);
  },
});
