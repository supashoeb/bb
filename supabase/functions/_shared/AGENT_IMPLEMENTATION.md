# Agent System Implementation

This document describes the implementation of the BaseAgent abstract class and AgentRegistry system for the autonomous trading cluster.

## Overview

The agent system provides a foundation for building specialized trading agents (Researcher, Analyst, Risk Manager) with shared functionality for timeout handling, logging, and dynamic registration.

## Components

### 1. BaseAgent Abstract Class

**File:** `base-agent.ts`

**Purpose:** Provides a common base class for all trading agents with built-in timeout handling, logging, and error management.

**Key Features:**
- Abstract `analyze()` method that must be implemented by concrete agents
- `decide()` method that wraps analysis with timeout handling (10 seconds)
- Automatic logging of all decisions to the database
- Error handling with automatic VETO on failures
- Integration with Supabase for database persistence

**Requirements Satisfied:**
- Requirement 12.1: BaseAgent abstract class with analyze, decide, and log methods

**Usage Pattern:**
```typescript
class MyAgent extends BaseAgent {
  async analyze(symbol: string, context?: Record<string, any>): Promise<AgentResult> {
    // Implement analysis logic
    return {
      decision: 'APPROVE' | 'VETO',
      reason: 'explanation',
      metadata: { /* additional data */ }
    };
  }
}
```

### 2. AgentRegistry

**File:** `agent-registry.ts`

**Purpose:** Provides centralized registration and lookup of agent instances for dynamic agent management.

**Key Features:**
- Register/unregister agents by name
- Look up agents by name or pattern
- Global singleton instance via `getAgentRegistry()`
- Support for iterating over all registered agents
- Pattern-based filtering for agent groups

**Requirements Satisfied:**
- Requirement 12.4: Agent registry that dynamically loads agent instances

**Usage Pattern:**
```typescript
const registry = getAgentRegistry();

// Register agents
registry.register(new ResearcherAgent('researcher', url, key));
registry.register(new AnalystAgent('analyst', url, key));

// Look up agents
const researcher = registry.get('researcher');

// Get all agents
const allAgents = registry.getAllAgents();
```

## Design Decisions

### 1. Timeout Handling

The BaseAgent implements a 10-second timeout for all agent decisions using `Promise.race()`. This ensures that:
- No agent can hang the system indefinitely
- Timeouts are treated as VETO decisions for safety
- The orchestrator can continue processing even if an agent fails

### 2. Error Safety

All errors in agent analysis are caught and converted to VETO decisions. This follows the "fail-safe" principle:
- If an agent encounters an error, it's safer to reject the trade
- Errors are logged with full stack traces for debugging
- The system continues operating even when individual agents fail

### 3. Database Integration

The BaseAgent integrates directly with Supabase for logging:
- All decisions are persisted to the `agent_logs` table
- Logging failures don't crash the agent (logged to console only)
- Metadata is preserved for post-mortem analysis

### 4. Registry Pattern

The AgentRegistry uses a singleton pattern to ensure:
- All parts of the system access the same registry
- Agents are registered once and reused
- No duplicate agent instances with the same name

## Testing

Both components include comprehensive unit tests:

### BaseAgent Tests
- `base-agent.test.ts` - 7 tests covering:
  - Name and timeout getters
  - Successful analysis flow
  - Error handling and VETO conversion
  - Timeout enforcement
  - Context passing

### AgentRegistry Tests
- `agent-registry.test.ts` - 14 tests covering:
  - Registration and duplicate prevention
  - Lookup and existence checks
  - Unregistration
  - Bulk operations (getAll, clear, forEach)
  - Pattern-based filtering
  - Singleton behavior

**Test Results:**
- BaseAgent: 7/7 passing
- AgentRegistry: 14/14 passing
- Total: 21/21 passing

## Integration with Orchestrator

The agent system is designed to integrate with the orchestrator as follows:

```typescript
// Initialize registry
const registry = getAgentRegistry();

// Register all agents
registry.register(new ResearcherAgent('researcher', url, key));
registry.register(new AnalystAgent('analyst', url, key));
registry.register(new RiskManagerAgent('risk-manager', url, key));

// Orchestrator evaluates consensus
async function evaluateConsensus(symbol: string): Promise<boolean> {
  const agents = registry.getAllAgents();
  
  for (const agent of agents) {
    const result = await agent.decide(symbol);
    
    if (result.decision === 'VETO') {
      console.log(`Trade rejected by ${agent.getName()}: ${result.reason}`);
      return false;
    }
  }
  
  return true; // All agents approved
}
```

## Next Steps

With the BaseAgent and AgentRegistry implemented, the next tasks are:

1. **Task 4:** Implement Asset Scanner
2. **Task 5:** Implement Researcher Agent (extends BaseAgent)
3. **Task 6:** Implement technical indicator calculations
4. **Task 7:** Implement Analyst Agent (extends BaseAgent)
5. **Task 8:** Implement Risk Manager Agent (extends BaseAgent)

Each agent will extend BaseAgent and be registered in the global registry for use by the orchestrator.

## Files Created

- `supabase/functions/_shared/base-agent.ts` - BaseAgent abstract class
- `supabase/functions/_shared/agent-registry.ts` - AgentRegistry implementation
- `supabase/functions/_shared/base-agent.test.ts` - BaseAgent unit tests
- `supabase/functions/_shared/agent-registry.test.ts` - AgentRegistry unit tests
- `supabase/functions/_shared/AGENT_IMPLEMENTATION.md` - This documentation

## Files Modified

- `supabase/functions/_shared/README.md` - Updated with BaseAgent and AgentRegistry documentation
