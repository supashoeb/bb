/**
 * Tests for Bot State Management
 */

import { assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { BotStateManager, BotState } from './bot-state.ts';

// Mock Supabase client for testing
function createMockSupabase() {
  let mockData = {
    id: 'test-id',
    state: 'stopped',
    mode: 'testnet',
    last_scan: null,
    config_json: { scan_interval_ms: 300000 },
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  return {
    from: (table: string) => ({
      select: () => ({
        order: () => ({
          limit: () => ({
            single: async () => ({ data: mockData, error: null }),
          }),
        }),
      }),
      update: (updates: any) => {
        mockData = { ...mockData, ...updates };
        return {
          eq: () => ({
            select: () => ({
              single: async () => ({ data: mockData, error: null }),
            }),
          }),
        };
      },
    }),
  } as any;
}

Deno.test('BotStateManager: readBotState returns current state', async () => {
  const supabase = createMockSupabase();
  const manager = new BotStateManager(supabase);

  const config = await manager.readBotState();

  assertEquals(config.state, 'stopped');
  assertEquals(config.mode, 'testnet');
});

Deno.test('BotStateManager: writeBotState updates state', async () => {
  const supabase = createMockSupabase();
  const manager = new BotStateManager(supabase);

  const updated = await manager.writeBotState('running');

  assertEquals(updated.state, 'running');
});

Deno.test('BotStateManager: isRunning returns correct boolean', async () => {
  const supabase = createMockSupabase();
  const manager = new BotStateManager(supabase);

  // Initially stopped
  let running = await manager.isRunning();
  assertEquals(running, false);

  // After setting to running
  await manager.writeBotState('running');
  running = await manager.isRunning();
  assertEquals(running, true);
});

Deno.test('BotStateManager: transitionState validates transitions', async () => {
  const supabase = createMockSupabase();
  const manager = new BotStateManager(supabase);

  // Valid transition: stopped -> running
  const config1 = await manager.transitionState('running');
  assertEquals(config1.state, 'running');

  // Valid transition: running -> paused
  const config2 = await manager.transitionState('paused');
  assertEquals(config2.state, 'paused');

  // Valid transition: paused -> stopped
  const config3 = await manager.transitionState('stopped');
  assertEquals(config3.state, 'stopped');
});

Deno.test('BotStateManager: transitionState rejects invalid transitions', async () => {
  const supabase = createMockSupabase();
  const manager = new BotStateManager(supabase);

  // Start in stopped state
  await manager.writeBotState('stopped');

  // Invalid transition: stopped -> paused (must go through running)
  await assertRejects(
    async () => {
      await manager.transitionState('paused');
    },
    Error,
    'Invalid state transition'
  );
});

Deno.test('BotStateManager: updateBotMode changes mode', async () => {
  const supabase = createMockSupabase();
  const manager = new BotStateManager(supabase);

  const updated = await manager.updateBotMode('mainnet');

  assertEquals(updated.mode, 'mainnet');
});

Deno.test('BotStateManager: updateLastScan updates timestamp', async () => {
  const supabase = createMockSupabase();
  const manager = new BotStateManager(supabase);

  const before = await manager.readBotState();
  assertEquals(before.lastScan, undefined);

  const updated = await manager.updateLastScan();

  // Should have a lastScan timestamp now
  assertEquals(updated.lastScan !== undefined, true);
});


// Property-Based Tests
import fc from 'npm:fast-check@3.13.2';

// **Feature: autonomous-trading-cluster, Property 23: Bot state persistence round-trip**
// **Validates: Requirements 14.5, 14.6**
Deno.test('Property 23: Bot state persistence round-trip', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.constantFrom('running' as const, 'stopped' as const, 'paused' as const),
      async (state) => {
        const supabase = createMockSupabase();
        const manager = new BotStateManager(supabase);

        // Write state
        await manager.writeBotState(state);

        // Read state back
        const retrieved = await manager.readBotState();

        // Property: Reading after writing should return the same state
        assertEquals(
          retrieved.state,
          state,
          `Round-trip failed: wrote ${state}, read ${retrieved.state}`
        );

        return true;
      }
    ),
    { numRuns: 100 }
  );
});

Deno.test('Property: Multiple state transitions preserve consistency', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(
        fc.constantFrom('running' as const, 'stopped' as const, 'paused' as const),
        { minLength: 1, maxLength: 10 }
      ),
      async (states) => {
        const supabase = createMockSupabase();
        const manager = new BotStateManager(supabase);

        // Apply each state transition
        for (const state of states) {
          await manager.writeBotState(state);
        }

        // Read final state
        const finalState = await manager.readBotState();

        // Property: Final state should match the last state written
        assertEquals(
          finalState.state,
          states[states.length - 1],
          `Final state mismatch after ${states.length} transitions`
        );

        return true;
      }
    ),
    { numRuns: 100 }
  );
});

Deno.test('Property: State transitions are idempotent', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.constantFrom('running' as const, 'stopped' as const, 'paused' as const),
      async (state) => {
        const supabase = createMockSupabase();
        const manager = new BotStateManager(supabase);

        // Write state twice
        await manager.writeBotState(state);
        const firstRead = await manager.readBotState();
        
        await manager.writeBotState(state);
        const secondRead = await manager.readBotState();

        // Property: Writing the same state twice should be idempotent
        assertEquals(
          firstRead.state,
          secondRead.state,
          `State changed after writing same value twice: ${state}`
        );

        return true;
      }
    ),
    { numRuns: 100 }
  );
});

Deno.test('Property: Mode changes preserve state', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.record({
        initialState: fc.constantFrom('running' as const, 'stopped' as const, 'paused' as const),
        mode: fc.constantFrom('testnet' as const, 'mainnet' as const),
      }),
      async ({ initialState, mode }) => {
        const supabase = createMockSupabase();
        const manager = new BotStateManager(supabase);

        // Set initial state
        await manager.writeBotState(initialState);

        // Change mode
        await manager.updateBotMode(mode);

        // Read state
        const config = await manager.readBotState();

        // Property: Changing mode should not affect state
        assertEquals(
          config.state,
          initialState,
          `State changed when updating mode: expected ${initialState}, got ${config.state}`
        );
        assertEquals(
          config.mode,
          mode,
          `Mode not updated correctly: expected ${mode}, got ${config.mode}`
        );

        return true;
      }
    ),
    { numRuns: 100 }
  );
});
