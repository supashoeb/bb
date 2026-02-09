import { assertEquals, assertThrows } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { AgentRegistry, getAgentRegistry, resetAgentRegistry } from './agent-registry.ts';
import { BaseAgent } from './base-agent.ts';
import { AgentResult } from './types.ts';

// Mock agent for testing
class MockAgent extends BaseAgent {
  async analyze(symbol: string): Promise<AgentResult> {
    return {
      decision: 'APPROVE',
      reason: `Mock analysis for ${symbol}`,
    };
  }
}

// Test configuration
const MOCK_SUPABASE_URL = 'https://mock.supabase.co';
const MOCK_SUPABASE_KEY = 'mock-key';

Deno.test({
  name: 'AgentRegistry: register adds agent to registry',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const agent = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    
    registry.register(agent);
    
    assertEquals(registry.has('test-agent'), true);
    assertEquals(registry.count(), 1);
  },
});

Deno.test({
  name: 'AgentRegistry: register throws error for duplicate agent name',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const agent1 = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const agent2 = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    
    registry.register(agent1);
    
    assertThrows(
      () => registry.register(agent2),
      Error,
      "Agent 'test-agent' is already registered"
    );
  },
});

Deno.test({
  name: 'AgentRegistry: get returns registered agent',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const agent = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    
    registry.register(agent);
    const retrieved = registry.get('test-agent');
    
    assertEquals(retrieved, agent);
  },
});

Deno.test({
  name: 'AgentRegistry: get returns undefined for non-existent agent',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const retrieved = registry.get('non-existent');
    
    assertEquals(retrieved, undefined);
  },
});

Deno.test({
  name: 'AgentRegistry: unregister removes agent from registry',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const agent = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    
    registry.register(agent);
    const result = registry.unregister('test-agent');
    
    assertEquals(result, true);
    assertEquals(registry.has('test-agent'), false);
    assertEquals(registry.count(), 0);
  },
});

Deno.test({
  name: 'AgentRegistry: unregister returns false for non-existent agent',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const result = registry.unregister('non-existent');
    
    assertEquals(result, false);
  },
});

Deno.test({
  name: 'AgentRegistry: getAgentNames returns all registered agent names',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const agent1 = new MockAgent('agent-1', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const agent2 = new MockAgent('agent-2', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const agent3 = new MockAgent('agent-3', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    
    registry.register(agent1);
    registry.register(agent2);
    registry.register(agent3);
    
    const names = registry.getAgentNames();
    
    assertEquals(names.length, 3);
    assertEquals(names.includes('agent-1'), true);
    assertEquals(names.includes('agent-2'), true);
    assertEquals(names.includes('agent-3'), true);
  },
});

Deno.test({
  name: 'AgentRegistry: getAllAgents returns all registered agents',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const agent1 = new MockAgent('agent-1', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const agent2 = new MockAgent('agent-2', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    
    registry.register(agent1);
    registry.register(agent2);
    
    const agents = registry.getAllAgents();
    
    assertEquals(agents.length, 2);
    assertEquals(agents.includes(agent1), true);
    assertEquals(agents.includes(agent2), true);
  },
});

Deno.test({
  name: 'AgentRegistry: clear removes all agents',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const agent1 = new MockAgent('agent-1', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const agent2 = new MockAgent('agent-2', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    
    registry.register(agent1);
    registry.register(agent2);
    registry.clear();
    
    assertEquals(registry.count(), 0);
    assertEquals(registry.getAgentNames().length, 0);
  },
});

Deno.test({
  name: 'AgentRegistry: forEach iterates over all agents',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const agent1 = new MockAgent('agent-1', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const agent2 = new MockAgent('agent-2', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    
    registry.register(agent1);
    registry.register(agent2);
    
    const visited: string[] = [];
    registry.forEach((agent, name) => {
      visited.push(name);
    });
    
    assertEquals(visited.length, 2);
    assertEquals(visited.includes('agent-1'), true);
    assertEquals(visited.includes('agent-2'), true);
  },
});

Deno.test({
  name: 'AgentRegistry: getByPattern returns matching agents',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const researcher = new MockAgent('researcher-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const analyst = new MockAgent('analyst-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const riskManager = new MockAgent('risk-manager-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    
    registry.register(researcher);
    registry.register(analyst);
    registry.register(riskManager);
    
    const agentPattern = registry.getByPattern(/.*-agent$/);
    
    assertEquals(agentPattern.length, 3);
  },
});

Deno.test({
  name: 'AgentRegistry: getByPattern filters correctly',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    const registry = new AgentRegistry();
    const researcher = new MockAgent('researcher-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const analyst = new MockAgent('analyst-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    const scanner = new MockAgent('asset-scanner', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    
    registry.register(researcher);
    registry.register(analyst);
    registry.register(scanner);
    
    const agentPattern = registry.getByPattern(/.*-agent$/);
    
    assertEquals(agentPattern.length, 2);
    assertEquals(agentPattern.some(a => a.getName() === 'researcher-agent'), true);
    assertEquals(agentPattern.some(a => a.getName() === 'analyst-agent'), true);
    assertEquals(agentPattern.some(a => a.getName() === 'asset-scanner'), false);
  },
});

Deno.test({
  name: 'AgentRegistry: getAgentRegistry returns singleton instance',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    resetAgentRegistry();
    
    const registry1 = getAgentRegistry();
    const registry2 = getAgentRegistry();
    
    assertEquals(registry1, registry2);
  },
});

Deno.test({
  name: 'AgentRegistry: resetAgentRegistry creates new instance',
  sanitizeResources: false,
  sanitizeOps: false,
  fn: () => {
    resetAgentRegistry();
    
    const registry1 = getAgentRegistry();
    const agent = new MockAgent('test-agent', MOCK_SUPABASE_URL, MOCK_SUPABASE_KEY);
    registry1.register(agent);
    
    assertEquals(registry1.count(), 1);
    
    resetAgentRegistry();
    const registry2 = getAgentRegistry();
    
    assertEquals(registry2.count(), 0);
  },
});
