import { ApiError } from './types.ts';

/**
 * Sleep utility for delays
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry a function with exponential backoff
 * 
 * @param fn - The async function to retry
 * @param maxRetries - Maximum number of retry attempts (default: 5)
 * @param baseDelay - Base delay in milliseconds (default: 1000)
 * @returns The result of the function
 * @throws The last error if all retries fail
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 5,
  baseDelay: number = 1000
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      // If this was the last attempt, throw the error
      if (attempt === maxRetries - 1) {
        throw lastError;
      }

      // Calculate exponential backoff delay: baseDelay * 2^attempt
      const delay = baseDelay * Math.pow(2, attempt);
      
      console.warn(
        `Attempt ${attempt + 1}/${maxRetries} failed: ${lastError.message}. ` +
        `Retrying in ${delay}ms...`
      );
      
      await sleep(delay);
    }
  }

  // This should never be reached, but TypeScript needs it
  throw lastError || new Error('Max retries exceeded');
}

/**
 * Circuit breaker pattern for external API calls
 * Prevents cascading failures by stopping requests to failing services
 */
export class CircuitBreaker {
  private failures: number = 0;
  private lastFailure?: Date;
  private readonly threshold: number;
  private readonly resetTimeout: number;
  private readonly name: string;

  /**
   * @param name - Name of the circuit breaker (for logging)
   * @param threshold - Number of failures before opening circuit (default: 5)
   * @param resetTimeout - Time in ms before attempting to close circuit (default: 60000 = 1 minute)
   */
  constructor(
    name: string,
    threshold: number = 5,
    resetTimeout: number = 60000
  ) {
    this.name = name;
    this.threshold = threshold;
    this.resetTimeout = resetTimeout;
  }

  /**
   * Execute a function with circuit breaker protection
   * 
   * @param fn - The async function to execute
   * @returns The result of the function
   * @throws Error if circuit is open or function fails
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.isOpen()) {
      const error = new Error(
        `Circuit breaker '${this.name}' is open. ` +
        `Service unavailable after ${this.failures} failures.`
      );
      console.error(error.message);
      throw error;
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  /**
   * Check if the circuit is open (blocking requests)
   */
  private isOpen(): boolean {
    // Circuit is closed if failures are below threshold
    if (this.failures < this.threshold) {
      return false;
    }

    // No last failure recorded, shouldn't happen but handle it
    if (!this.lastFailure) {
      return false;
    }

    // Check if enough time has passed to attempt reset
    const elapsed = Date.now() - this.lastFailure.getTime();
    if (elapsed > this.resetTimeout) {
      console.info(
        `Circuit breaker '${this.name}' attempting reset after ${elapsed}ms`
      );
      this.reset();
      return false;
    }

    // Circuit is open
    return true;
  }

  /**
   * Handle successful execution
   */
  private onSuccess(): void {
    if (this.failures > 0) {
      console.info(
        `Circuit breaker '${this.name}' recovered after ${this.failures} failures`
      );
    }
    this.failures = 0;
    this.lastFailure = undefined;
  }

  /**
   * Handle failed execution
   */
  private onFailure(): void {
    this.failures++;
    this.lastFailure = new Date();
    
    console.warn(
      `Circuit breaker '${this.name}' failure count: ${this.failures}/${this.threshold}`
    );

    if (this.failures >= this.threshold) {
      console.error(
        `Circuit breaker '${this.name}' opened after ${this.failures} failures`
      );
    }
  }

  /**
   * Reset the circuit breaker
   */
  private reset(): void {
    this.failures = 0;
    this.lastFailure = undefined;
  }

  /**
   * Get current state for monitoring
   */
  getState(): {
    name: string;
    failures: number;
    isOpen: boolean;
    lastFailure?: Date;
  } {
    return {
      name: this.name,
      failures: this.failures,
      isOpen: this.isOpen(),
      lastFailure: this.lastFailure,
    };
  }
}

/**
 * Create a standardized API error
 */
export function createApiError(
  code: string,
  message: string,
  statusCode?: number,
  details?: any
): ApiError {
  return {
    code,
    message,
    statusCode,
    details,
  };
}

/**
 * Check if an error is an API error
 */
export function isApiError(error: unknown): error is ApiError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    'message' in error
  );
}

/**
 * Extract error message from various error types
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (isApiError(error)) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return 'Unknown error occurred';
}

/**
 * Extract stack trace from error
 */
export function getStackTrace(error: unknown): string | undefined {
  if (error instanceof Error && error.stack) {
    return error.stack;
  }
  return undefined;
}
