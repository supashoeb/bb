import { assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import * as fc from 'fast-check';
import { withRetry, CircuitBreaker, sleep } from './error-handling.ts';

// **Feature: autonomous-trading-cluster, Property 3: Exponential backoff on API failures**
Deno.test('Property 3: Exponential backoff on API failures', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 1, max: 5 }), // maxRetries
      fc.integer({ min: 10, max: 50 }), // baseDelay (reduced for faster testing)
      fc.integer({ min: 1, max: 10 }), // failureCount (how many times to fail before succeeding)
      async (maxRetries, baseDelay, failureCount) => {
        // Track the delays between retry attempts
        const delays: number[] = [];
        let attemptCount = 0;
        const startTime = Date.now();
        let lastAttemptTime = startTime;

        const failingFunction = async () => {
          const currentTime = Date.now();
          const timeSinceLastAttempt = currentTime - lastAttemptTime;
          
          if (attemptCount > 0) {
            delays.push(timeSinceLastAttempt);
          }
          
          lastAttemptTime = currentTime;
          attemptCount++;

          if (attemptCount < failureCount) {
            throw new Error(`Attempt ${attemptCount} failed`);
          }
          return 'success';
        };

        try {
          // Only test if failureCount is within maxRetries
          if (failureCount <= maxRetries) {
            await withRetry(failingFunction, maxRetries, baseDelay);
            
            // Verify exponential backoff pattern
            // Each delay should be approximately baseDelay * 2^(attempt-1)
            // We allow 30% tolerance for timing variations
            for (let i = 0; i < delays.length; i++) {
              const expectedDelay = baseDelay * Math.pow(2, i);
              const actualDelay = delays[i];
              const tolerance = expectedDelay * 0.3; // 30% tolerance
              
              const isWithinTolerance = 
                actualDelay >= expectedDelay - tolerance &&
                actualDelay <= expectedDelay + tolerance + 50; // +50ms for execution overhead
              
              if (!isWithinTolerance) {
                console.log(`Delay mismatch at attempt ${i + 1}:`, {
                  expected: expectedDelay,
                  actual: actualDelay,
                  tolerance,
                  baseDelay,
                  attempt: i
                });
                return false;
              }
            }
            return true;
          } else {
            // Should throw after maxRetries
            await assertRejects(
              async () => await withRetry(failingFunction, maxRetries, baseDelay),
              Error
            );
            
            // Verify we got exactly maxRetries attempts
            return attemptCount === maxRetries;
          }
        } catch (error) {
          // If failureCount > maxRetries, we expect an error
          if (failureCount > maxRetries) {
            return attemptCount === maxRetries;
          }
          throw error;
        }
      }
    ),
    { numRuns: 50, endOnFailure: true } // Reduced to 50 runs for faster execution
  );
});

// Unit test: Basic retry success case
Deno.test('withRetry: succeeds on first attempt', async () => {
  let attempts = 0;
  const fn = async () => {
    attempts++;
    return 'success';
  };

  const result = await withRetry(fn, 3, 100);
  assertEquals(result, 'success');
  assertEquals(attempts, 1);
});

// Unit test: Retry until success
Deno.test('withRetry: retries until success', async () => {
  let attempts = 0;
  const fn = async () => {
    attempts++;
    if (attempts < 3) {
      throw new Error('Not yet');
    }
    return 'success';
  };

  const result = await withRetry(fn, 5, 100);
  assertEquals(result, 'success');
  assertEquals(attempts, 3);
});

// Unit test: Exhausts retries
Deno.test('withRetry: throws after max retries', async () => {
  let attempts = 0;
  const fn = async () => {
    attempts++;
    throw new Error('Always fails');
  };

  await assertRejects(
    async () => await withRetry(fn, 3, 100),
    Error,
    'Always fails'
  );
  assertEquals(attempts, 3);
});

// Unit test: Circuit breaker opens after threshold
Deno.test('CircuitBreaker: opens after threshold failures', async () => {
  const breaker = new CircuitBreaker('test', 3, 60000);
  let attempts = 0;

  const failingFn = async () => {
    attempts++;
    throw new Error('Service unavailable');
  };

  // First 3 attempts should fail normally
  for (let i = 0; i < 3; i++) {
    await assertRejects(
      async () => await breaker.execute(failingFn),
      Error,
      'Service unavailable'
    );
  }

  assertEquals(attempts, 3);

  // 4th attempt should be blocked by open circuit
  await assertRejects(
    async () => await breaker.execute(failingFn),
    Error,
    'Circuit breaker'
  );

  // Attempts should still be 3 (circuit blocked the 4th)
  assertEquals(attempts, 3);
});

// Unit test: Circuit breaker closes on success
Deno.test('CircuitBreaker: closes on success', async () => {
  const breaker = new CircuitBreaker('test', 3, 60000);
  let attempts = 0;

  // Fail twice
  for (let i = 0; i < 2; i++) {
    await assertRejects(
      async () => await breaker.execute(async () => {
        attempts++;
        throw new Error('Fail');
      }),
      Error
    );
  }

  assertEquals(attempts, 2);

  // Succeed once
  const result = await breaker.execute(async () => {
    attempts++;
    return 'success';
  });

  assertEquals(result, 'success');
  assertEquals(attempts, 3);

  // Should be able to execute again (circuit closed)
  const result2 = await breaker.execute(async () => {
    attempts++;
    return 'success2';
  });

  assertEquals(result2, 'success2');
  assertEquals(attempts, 4);
});

// Unit test: Circuit breaker resets after timeout
Deno.test('CircuitBreaker: resets after timeout', async () => {
  const breaker = new CircuitBreaker('test', 2, 500); // 500ms timeout
  let attempts = 0;

  // Fail twice to open circuit
  for (let i = 0; i < 2; i++) {
    await assertRejects(
      async () => await breaker.execute(async () => {
        attempts++;
        throw new Error('Fail');
      }),
      Error
    );
  }

  assertEquals(attempts, 2);

  // Circuit should be open
  await assertRejects(
    async () => await breaker.execute(async () => {
      attempts++;
      return 'success';
    }),
    Error,
    'Circuit breaker'
  );

  assertEquals(attempts, 2); // Still 2, circuit blocked

  // Wait for reset timeout
  await sleep(600);

  // Circuit should be closed now, allowing execution
  const result = await breaker.execute(async () => {
    attempts++;
    return 'success';
  });

  assertEquals(result, 'success');
  assertEquals(attempts, 3);
});
