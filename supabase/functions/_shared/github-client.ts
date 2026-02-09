import { GitHubCommit, GitHubRepository } from './types.ts';
import { CircuitBreaker, withRetry, createApiError } from './error-handling.ts';

/**
 * GitHub API client with rate limit handling and caching
 * 
 * Requirements:
 * - 2.1: Query GitHub Commits API for project repositories
 * - Rate limit: 5000 requests/hour
 * - Cache TTL: 1 hour
 */
export class GitHubClient {
  private readonly baseUrl = 'https://api.github.com';
  private readonly circuitBreaker: CircuitBreaker;
  private readonly cache: Map<string, CacheEntry<any>>;
  private readonly cacheTtlMs: number = 60 * 60 * 1000; // 1 hour

  constructor(private readonly token?: string) {
    this.circuitBreaker = new CircuitBreaker('github-api', 5, 60000);
    this.cache = new Map();
  }

  /**
   * Get commits for a repository within a time range
   * 
   * @param owner - Repository owner (e.g., 'bitcoin')
   * @param repo - Repository name (e.g., 'bitcoin')
   * @param since - ISO 8601 date string for start of range
   * @param until - ISO 8601 date string for end of range (optional)
   * @returns Array of commits
   */
  async getCommits(
    owner: string,
    repo: string,
    since: string,
    until?: string
  ): Promise<GitHubCommit[]> {
    const cacheKey = `commits:${owner}/${repo}:${since}:${until || 'now'}`;
    
    // Check cache first
    const cached = this.getFromCache<GitHubCommit[]>(cacheKey);
    if (cached) {
      console.log(`Cache hit for ${cacheKey}`);
      return cached;
    }

    // Build query parameters
    const params = new URLSearchParams({
      since,
      per_page: '100',
    });
    if (until) {
      params.append('until', until);
    }

    const url = `${this.baseUrl}/repos/${owner}/${repo}/commits?${params}`;

    try {
      const commits = await this.circuitBreaker.execute(async () => {
        return await withRetry(async () => {
          const response = await this.fetch(url);
          
          if (!response.ok) {
            throw createApiError(
              'GITHUB_API_ERROR',
              `GitHub API returned ${response.status}: ${response.statusText}`,
              response.status,
              { owner, repo, since, until }
            );
          }

          // Check rate limit headers
          this.checkRateLimit(response);

          const data = await response.json();
          return data as GitHubCommit[];
        }, 3, 1000);
      });

      // Cache the result
      this.setCache(cacheKey, commits);

      return commits;
    } catch (error) {
      console.error(`Failed to fetch commits for ${owner}/${repo}:`, error);
      throw error;
    }
  }

  /**
   * Get repository information
   * 
   * @param owner - Repository owner
   * @param repo - Repository name
   * @returns Repository information
   */
  async getRepository(owner: string, repo: string): Promise<GitHubRepository> {
    const cacheKey = `repo:${owner}/${repo}`;
    
    // Check cache first
    const cached = this.getFromCache<GitHubRepository>(cacheKey);
    if (cached) {
      console.log(`Cache hit for ${cacheKey}`);
      return cached;
    }

    const url = `${this.baseUrl}/repos/${owner}/${repo}`;

    try {
      const repository = await this.circuitBreaker.execute(async () => {
        return await withRetry(async () => {
          const response = await this.fetch(url);
          
          if (!response.ok) {
            throw createApiError(
              'GITHUB_API_ERROR',
              `GitHub API returned ${response.status}: ${response.statusText}`,
              response.status,
              { owner, repo }
            );
          }

          // Check rate limit headers
          this.checkRateLimit(response);

          const data = await response.json();
          return data as GitHubRepository;
        }, 3, 1000);
      });

      // Cache the result
      this.setCache(cacheKey, repository);

      return repository;
    } catch (error) {
      console.error(`Failed to fetch repository ${owner}/${repo}:`, error);
      throw error;
    }
  }

  /**
   * Count commits in the last N days
   * 
   * @param owner - Repository owner
   * @param repo - Repository name
   * @param days - Number of days to look back (default: 7)
   * @returns Number of commits
   */
  async getCommitCount(owner: string, repo: string, days: number = 7): Promise<number> {
    const since = new Date();
    since.setDate(since.getDate() - days);
    
    const commits = await this.getCommits(owner, repo, since.toISOString());
    return commits.length;
  }

  /**
   * Parse GitHub repository URL to extract owner and repo
   * 
   * @param url - GitHub repository URL (e.g., 'https://github.com/bitcoin/bitcoin')
   * @returns Object with owner and repo, or null if invalid
   */
  static parseRepoUrl(url: string): { owner: string; repo: string } | null {
    try {
      // Handle various URL formats
      const patterns = [
        /github\.com\/([^\/]+)\/([^\/]+)/i,
        /^([^\/]+)\/([^\/]+)$/,
      ];

      for (const pattern of patterns) {
        const match = url.match(pattern);
        if (match) {
          const owner = match[1];
          let repo = match[2];
          
          // Remove .git suffix if present
          repo = repo.replace(/\.git$/, '');
          
          return { owner, repo };
        }
      }

      return null;
    } catch (error) {
      console.error('Failed to parse GitHub URL:', error);
      return null;
    }
  }

  /**
   * Make authenticated fetch request
   */
  private async fetch(url: string): Promise<Response> {
    const headers: HeadersInit = {
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'Sovereign-Infinity-Trading-Bot',
    };

    // Add authentication if token is provided
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    return await fetch(url, { headers });
  }

  /**
   * Check rate limit from response headers and log warnings
   */
  private checkRateLimit(response: Response): void {
    const remaining = response.headers.get('x-ratelimit-remaining');
    const limit = response.headers.get('x-ratelimit-limit');
    const reset = response.headers.get('x-ratelimit-reset');

    if (remaining && limit) {
      const remainingNum = parseInt(remaining, 10);
      const limitNum = parseInt(limit, 10);
      const percentRemaining = (remainingNum / limitNum) * 100;

      if (percentRemaining < 10) {
        const resetDate = reset ? new Date(parseInt(reset, 10) * 1000) : null;
        console.warn(
          `GitHub API rate limit low: ${remaining}/${limit} remaining. ` +
          `Resets at ${resetDate?.toISOString() || 'unknown'}`
        );
      }
    }
  }

  /**
   * Get value from cache if not expired
   */
  private getFromCache<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) {
      return null;
    }

    const now = Date.now();
    if (now - entry.timestamp > this.cacheTtlMs) {
      // Cache expired
      this.cache.delete(key);
      return null;
    }

    return entry.value as T;
  }

  /**
   * Set value in cache with current timestamp
   */
  private setCache<T>(key: string, value: T): void {
    this.cache.set(key, {
      value,
      timestamp: Date.now(),
    });
  }

  /**
   * Clear all cached data
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get circuit breaker state for monitoring
   */
  getCircuitBreakerState() {
    return this.circuitBreaker.getState();
  }
}

/**
 * Cache entry with timestamp
 */
interface CacheEntry<T> {
  value: T;
  timestamp: number;
}
