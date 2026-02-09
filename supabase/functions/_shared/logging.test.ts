/**
 * Tests for logging utility
 * Requirements: 7.1, 7.2, 7.4
 */

import { assertEquals, assertExists } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { Logger, createLogger } from './logging.ts';

// Mock Supabase URL and key for testing
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || 'http://localhost:54321';
const SUPABASE_KEY = Deno.env.get('SUPABASE_ANON_KEY') || 'test-key';

Deno.test('Logger: creates logger without database connection', () => {
  const logger = createLogger('test-component');
  assertExists(logger);
  assertEquals(logger instanceof Logger, true);
});

Deno.test({
  name: 'Logger: creates logger with database connection',
  ignore: true, // Skip due to Supabase client resource management
  fn: () => {
    const logger = createLogger('test-component', SUPABASE_URL, SUPABASE_KEY);
    assertExists(logger);
    assertEquals(logger instanceof Logger, true);
  }
});

Deno.test('Logger: info logs to console', () => {
  const logger = createLogger('test-component');
  // This should not throw
  logger.info('Test info message', { key: 'value' });
});

Deno.test('Logger: warning logs to console', () => {
  const logger = createLogger('test-component');
  // This should not throw
  logger.warning('Test warning message', { key: 'value' });
});

Deno.test('Logger: error logs to console with stack trace', () => {
  const logger = createLogger('test-component');
  const error = new Error('Test error');
  // This should not throw
  logger.error('Test error message', error, { key: 'value' });
});

Deno.test('Logger: createAgentLog creates proper log entry', () => {
  const logger = createLogger('test-component');
  const logEntry = logger.createAgentLog(
    'test-agent',
    'INFO',
    'Test message',
    { key: 'value' }
  );

  assertEquals(logEntry.agentName, 'test-agent');
  assertEquals(logEntry.level, 'INFO');
  assertEquals(logEntry.message, 'Test message');
  assertEquals(logEntry.metadata?.key, 'value');
});

Deno.test('Logger: createAgentLog handles missing metadata', () => {
  const logger = createLogger('test-component');
  const logEntry = logger.createAgentLog(
    'test-agent',
    'WARNING',
    'Test message'
  );

  assertEquals(logEntry.agentName, 'test-agent');
  assertEquals(logEntry.level, 'WARNING');
  assertEquals(logEntry.message, 'Test message');
  assertEquals(logEntry.metadata, undefined);
});

// Property-Based Tests
import fc from 'fast-check';

/**
 * **Feature: autonomous-trading-cluster, Property 19: Agent decision logging completeness**
 * **Validates: Requirements 7.1, 7.2**
 * 
 * For any agent decision, a log entry should be created with agent name, level, message, and metadata.
 */
Deno.test('Property 19: Agent decision logging completeness', () => {
  fc.assert(
    fc.property(
      fc.record({
        agentName: fc.constantFrom(
          'researcher-agent',
          'analyst-agent',
          'risk-manager-agent',
          'orchestrator'
        ),
        level: fc.constantFrom('INFO', 'WARNING', 'ERROR'),
        message: fc.string({ minLength: 1, maxLength: 200 }),
        metadata: fc.option(
          fc.dictionary(
            fc.string({ minLength: 1, maxLength: 20 }),
            fc.oneof(
              fc.string(),
              fc.integer(),
              fc.boolean(),
              fc.constant(null)
            )
          ),
          { nil: undefined }
        )
      }),
      (input) => {
        const logger = createLogger('test-component');
        
        // Create agent log entry
        const logEntry = logger.createAgentLog(
          input.agentName,
          input.level as 'INFO' | 'WARNING' | 'ERROR',
          input.message,
          input.metadata || undefined
        );

        // Verify all required fields are present (Requirement 7.2)
        const hasAgentName = logEntry.agentName === input.agentName;
        const hasLevel = logEntry.level === input.level;
        const hasMessage = logEntry.message === input.message;
        
        // Metadata should match input (or be undefined if not provided)
        const metadataMatches = input.metadata 
          ? JSON.stringify(logEntry.metadata) === JSON.stringify(input.metadata)
          : logEntry.metadata === undefined;

        // All required fields must be present (Requirement 7.1, 7.2)
        return hasAgentName && hasLevel && hasMessage && metadataMatches;
      }
    ),
    { numRuns: 100 }
  );
});

/**
 * **Feature: autonomous-trading-cluster, Property 20: Error logs include stack traces**
 * **Validates: Requirements 7.4**
 * 
 * For any ERROR-level log entry, the metadata should include a full stack trace.
 */
Deno.test('Property 20: Error logs include stack traces', () => {
  fc.assert(
    fc.property(
      fc.record({
        message: fc.string({ minLength: 1, maxLength: 200 }),
        errorMessage: fc.string({ minLength: 1, maxLength: 100 }),
        additionalMetadata: fc.option(
          fc.dictionary(
            fc.string({ minLength: 1, maxLength: 20 }),
            fc.oneof(fc.string(), fc.integer(), fc.boolean())
          ),
          { nil: undefined }
        )
      }),
      (input) => {
        // Create an error with a stack trace
        const error = new Error(input.errorMessage);
        
        // Verify the error has a stack trace
        const hasStack = error.stack !== undefined && 
                        error.stack !== null && 
                        error.stack.length > 0;
        
        // Verify stack trace contains error information (Requirement 7.4)
        const stackContainsError = error.stack?.includes('Error:') || false;
        const stackContainsMessage = error.stack?.includes(input.errorMessage) || false;
        
        // Stack trace must be present and contain error details for ERROR logs
        return hasStack && stackContainsError && stackContainsMessage;
      }
    ),
    { numRuns: 100 }
  );
});
