import { BaseAgent } from './base-agent.ts';
import { Logger, createLogger } from './logging.ts';

/**
 * Agent Registry for dynamic agent management
 * Provides centralized registration and lookup of agent instances
 * 
 * Requirements: 12.4 - Agent registry that dynamically loads agent instances
 */
export class AgentRegistry {
  private agents: Map<string, BaseAgent>;
  private logger: Logger;

  constructor() {
    this.agents = new Map();
    this.logger = createLogger('agent-registry');
  }

  /**
   * Register an agent instance
   * 
   * @param agent - The agent instance to register
   * @throws Error if an agent with the same name is already registered
   */
  register(agent: BaseAgent): void {
    const agentName = agent.getName();

    if (this.agents.has(agentName)) {
      const error = `Agent '${agentName}' is already registered`;
      this.logger.error(error);
      throw new Error(error);
    }

    this.agents.set(agentName, agent);
    this.logger.info(`Registered agent: ${agentName}`, {
      agentName,
      timeout: agent.getTimeout(),
    });
  }

  /**
   * Unregister an agent by name
   * 
   * @param agentName - The name of the agent to unregister
   * @returns true if the agent was unregistered, false if not found
   */
  unregister(agentName: string): boolean {
    const existed = this.agents.delete(agentName);
    
    if (existed) {
      this.logger.info(`Unregistered agent: ${agentName}`, { agentName });
    } else {
      this.logger.warning(`Attempted to unregister non-existent agent: ${agentName}`, {
        agentName,
      });
    }

    return existed;
  }

  /**
   * Get an agent by name
   * 
   * @param agentName - The name of the agent to retrieve
   * @returns The agent instance, or undefined if not found
   */
  get(agentName: string): BaseAgent | undefined {
    return this.agents.get(agentName);
  }

  /**
   * Check if an agent is registered
   * 
   * @param agentName - The name of the agent to check
   * @returns true if the agent is registered, false otherwise
   */
  has(agentName: string): boolean {
    return this.agents.has(agentName);
  }

  /**
   * Get all registered agent names
   * 
   * @returns Array of registered agent names
   */
  getAgentNames(): string[] {
    return Array.from(this.agents.keys());
  }

  /**
   * Get all registered agents
   * 
   * @returns Array of registered agent instances
   */
  getAllAgents(): BaseAgent[] {
    return Array.from(this.agents.values());
  }

  /**
   * Get the number of registered agents
   * 
   * @returns The count of registered agents
   */
  count(): number {
    return this.agents.size;
  }

  /**
   * Clear all registered agents
   */
  clear(): void {
    const count = this.agents.size;
    this.agents.clear();
    this.logger.info(`Cleared all agents from registry`, { count });
  }

  /**
   * Execute a callback for each registered agent
   * 
   * @param callback - Function to execute for each agent
   */
  forEach(callback: (agent: BaseAgent, name: string) => void): void {
    this.agents.forEach((agent, name) => callback(agent, name));
  }

  /**
   * Get agents by type (filter by name pattern)
   * Useful for getting all agents of a specific type
   * 
   * @param pattern - Regular expression pattern to match agent names
   * @returns Array of matching agent instances
   */
  getByPattern(pattern: RegExp): BaseAgent[] {
    const matching: BaseAgent[] = [];
    
    this.agents.forEach((agent, name) => {
      if (pattern.test(name)) {
        matching.push(agent);
      }
    });

    return matching;
  }
}

/**
 * Global singleton instance of the agent registry
 * This allows agents to be registered once and accessed throughout the application
 */
let globalRegistry: AgentRegistry | null = null;

/**
 * Get the global agent registry instance
 * Creates a new instance if one doesn't exist
 * 
 * @returns The global AgentRegistry instance
 */
export function getAgentRegistry(): AgentRegistry {
  if (!globalRegistry) {
    globalRegistry = new AgentRegistry();
  }
  return globalRegistry;
}

/**
 * Reset the global agent registry
 * Useful for testing or reinitialization
 */
export function resetAgentRegistry(): void {
  globalRegistry = null;
}
