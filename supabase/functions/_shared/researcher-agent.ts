import { BaseAgent } from './base-agent.ts';
import { ResearchResult } from './types.ts';
import { GitHubClient } from './github-client.ts';
import { ArkhamClient } from './arkham-client.ts';

/**
 * Researcher Agent - Validates project fundamentals
 * 
 * Requirements:
 * - 2.1: Query GitHub Commits API for project repositories
 * - 2.2: VETO if weekly commits < 5
 * - 2.3: Query Arkham API for on-chain flow data
 * - 2.4: VETO if exchange inflow > 1% of circulating supply
 * - 2.5: Return approval with metadata when all checks pass
 * - 12.2: Inherit from BaseAgent
 */
export class ResearcherAgent extends BaseAgent {
  private readonly githubClient: GitHubClient;
  private readonly arkhamClient: ArkhamClient;
  private readonly commitThreshold: number = 5;
  private readonly inflowThreshold: number = 1.0; // 1% of circulating supply

  constructor(
    supabaseUrl: string,
    supabaseKey: string,
    githubToken?: string,
    arkhamApiKey?: string
  ) {
    super('Researcher', supabaseUrl, supabaseKey);
    this.githubClient = new GitHubClient(githubToken);
    this.arkhamClient = new ArkhamClient(arkhamApiKey);
  }

  /**
   * Analyze a trading opportunity from fundamental perspective
   * 
   * @param symbol - Trading pair symbol (e.g., 'BTCUSDT')
   * @param context - Additional context including githubRepo
   * @returns ResearchResult with decision and metadata
   */
  async analyze(symbol: string, context?: Record<string, any>): Promise<ResearchResult> {
    this.logger.info(`Analyzing fundamentals for ${symbol}`, { symbol });

    try {
      // Extract base asset from symbol (e.g., 'BTC' from 'BTCUSDT')
      const baseAsset = this.extractBaseAsset(symbol);
      
      // Get GitHub repository from context or database
      const githubRepo = context?.githubRepo || await this.getGitHubRepo(symbol);
      
      if (!githubRepo) {
        this.logger.warning(
          `No GitHub repository found for ${symbol}, proceeding without commit analysis`,
          { symbol }
        );
      }

      // Check GitHub commit activity
      let weeklyCommits: number | undefined;
      let repoUrl: string | undefined;
      
      if (githubRepo) {
        const parsed = GitHubClient.parseRepoUrl(githubRepo);
        if (parsed) {
          repoUrl = `https://github.com/${parsed.owner}/${parsed.repo}`;
          
          try {
            weeklyCommits = await this.githubClient.getCommitCount(
              parsed.owner,
              parsed.repo,
              7 // Last 7 days
            );

            this.logger.info(
              `GitHub analysis for ${symbol}: ${weeklyCommits} commits in last 7 days`,
              { symbol, weeklyCommits, repoUrl }
            );

            // VETO if commits < threshold
            if (weeklyCommits < this.commitThreshold) {
              return {
                decision: 'VETO',
                reason: `Low development activity: ${weeklyCommits} commits in last 7 days (threshold: ${this.commitThreshold})`,
                metadata: {
                  weeklyCommits,
                  repoUrl,
                },
              };
            }
          } catch (error) {
            this.logger.warning(
              `Failed to fetch GitHub commits for ${symbol}, proceeding without commit analysis`,
              { symbol, error: error instanceof Error ? error.message : String(error) }
            );
          }
        }
      }

      // Check on-chain flow data
      let exchangeInflowPercent: number | undefined;
      
      try {
        const isHighInflow = await this.arkhamClient.isHighInflow(
          baseAsset,
          this.inflowThreshold
        );

        if (isHighInflow === true) {
          // Get detailed flow data for metadata
          const flowData = await this.arkhamClient.getExchangeFlows(baseAsset);
          exchangeInflowPercent = flowData?.inflowPercent;

          this.logger.info(
            `High exchange inflow detected for ${symbol}: ${exchangeInflowPercent}%`,
            { symbol, exchangeInflowPercent }
          );

          return {
            decision: 'VETO',
            reason: `High exchange inflow: ${exchangeInflowPercent?.toFixed(2)}% of circulating supply (threshold: ${this.inflowThreshold}%)`,
            metadata: {
              weeklyCommits,
              exchangeInflowPercent,
              repoUrl,
            },
          };
        } else if (isHighInflow === false) {
          // Get flow data for metadata
          const flowData = await this.arkhamClient.getExchangeFlows(baseAsset);
          exchangeInflowPercent = flowData?.inflowPercent;

          this.logger.info(
            `Exchange inflow for ${symbol}: ${exchangeInflowPercent}%`,
            { symbol, exchangeInflowPercent }
          );
        } else {
          // isHighInflow === null means data unavailable (graceful degradation)
          this.logger.info(
            `On-chain flow data unavailable for ${symbol}, proceeding without inflow analysis`,
            { symbol }
          );
        }
      } catch (error) {
        // This shouldn't happen due to graceful degradation in ArkhamClient,
        // but handle it just in case
        this.logger.warning(
          `Failed to check on-chain flows for ${symbol}, proceeding without inflow analysis`,
          { symbol, error: error instanceof Error ? error.message : String(error) }
        );
      }

      // All checks passed - APPROVE
      this.logger.info(
        `Fundamental analysis passed for ${symbol}`,
        { symbol, weeklyCommits, exchangeInflowPercent }
      );

      return {
        decision: 'APPROVE',
        reason: 'Fundamental analysis passed: healthy development activity and on-chain flows',
        metadata: {
          weeklyCommits,
          exchangeInflowPercent,
          repoUrl,
        },
      };
    } catch (error) {
      // Unexpected error - VETO for safety
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Analysis failed for ${symbol}`, error, { symbol });

      return {
        decision: 'VETO',
        reason: `Analysis error: ${errorMessage}`,
        metadata: {},
      };
    }
  }

  /**
   * Extract base asset from trading pair symbol
   * Examples: 'BTCUSDT' -> 'BTC', 'ETHUSDT' -> 'ETH'
   */
  private extractBaseAsset(symbol: string): string {
    // Remove common quote assets
    const quoteAssets = ['USDT', 'USDC', 'BUSD', 'USD', 'BTC', 'ETH'];
    
    for (const quote of quoteAssets) {
      if (symbol.endsWith(quote)) {
        return symbol.slice(0, -quote.length);
      }
    }
    
    // If no match, return the symbol as-is
    return symbol;
  }

  /**
   * Get GitHub repository URL from database
   * Queries the asset_metadata table for the symbol
   */
  private async getGitHubRepo(symbol: string): Promise<string | null> {
    try {
      const { data, error } = await this.supabase
        .from('asset_metadata')
        .select('github_repo')
        .eq('symbol', symbol)
        .single();

      if (error) {
        this.logger.warning(
          `No metadata found for ${symbol}`,
          { symbol, error: error.message }
        );
        return null;
      }

      return data?.github_repo || null;
    } catch (error) {
      this.logger.error(
        `Failed to fetch metadata for ${symbol}`,
        error,
        { symbol }
      );
      return null;
    }
  }

  /**
   * Get commit threshold for testing/configuration
   */
  getCommitThreshold(): number {
    return this.commitThreshold;
  }

  /**
   * Get inflow threshold for testing/configuration
   */
  getInflowThreshold(): number {
    return this.inflowThreshold;
  }
}
