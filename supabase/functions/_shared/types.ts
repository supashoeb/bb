// Core Trading Types

export interface Trade {
  id: string;
  symbol: string;
  side: 'LONG' | 'SHORT';
  entry: number;
  exit?: number;
  quantity: number;
  leverage: number;
  pnl?: number;
  pnlPercent?: number;
  convictionScore: number;
  stopLoss: number;
  takeProfit?: number;
  status: 'open' | 'closed' | 'liquidated';
  openedAt: Date;
  closedAt?: Date;
  binanceOrderId?: string;
  metadataJson?: Record<string, any>;
}

export interface AgentLog {
  id: string;
  agentName: string;
  level: 'INFO' | 'WARNING' | 'ERROR';
  message: string;
  metadata?: Record<string, any>;
  createdAt: Date;
}

export interface MarketMemory {
  id: string;
  symbol: string;
  embeddingVector: number[];
  outcomeSummary: string;
  pnlPercent: number;
  indicatorsJson: Record<string, any>;
  createdAt: Date;
}

export interface BotConfig {
  id: string;
  state: 'running' | 'stopped' | 'paused';
  mode: 'testnet' | 'mainnet';
  lastScan?: Date;
  configJson?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface Asset {
  symbol: string;
  volume24h: number;
  lastPrice: number;
  scannedAt: Date;
}

export interface AssetMetadata {
  symbol: string;
  githubRepo?: string;
  coingeckoId?: string;
  metadataJson?: Record<string, any>;
  updatedAt: Date;
}

// Agent Decision Types

export type AgentDecision = 'APPROVE' | 'VETO';

export interface AgentResult {
  decision: AgentDecision;
  reason?: string;
  metadata?: Record<string, any>;
}

export interface ResearchResult extends AgentResult {
  metadata?: {
    weeklyCommits?: number;
    exchangeInflowPercent?: number;
    repoUrl?: string;
  };
}

export interface AnalysisResult extends AgentResult {
  convictionScore: number;
  indicators: Map<string, Indicators>;
  recommendation: 'LONG' | 'SHORT' | 'NONE';
}

export interface RiskResult extends AgentResult {
  positionSize: number;
  leverage: number;
  stopLoss: number;
  takeProfit?: number;
  notionalValue: number;
}

// Technical Indicators

export interface Indicators {
  vwapAnchored: number;
  squeezeMomentum: number;
  adx: number;
  ema200: number;
}

export interface OHLCV {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// API Response Types

// Binance API Types
export interface BinanceFuturesPair {
  symbol: string;
  pair: string;
  contractType: string;
  deliveryDate: number;
  onboardDate: number;
  status: string;
  baseAsset: string;
  quoteAsset: string;
  marginAsset: string;
  pricePrecision: number;
  quantityPrecision: number;
  baseAssetPrecision: number;
  quotePrecision: number;
}

export interface Binance24hrTicker {
  symbol: string;
  priceChange: string;
  priceChangePercent: string;
  weightedAvgPrice: string;
  lastPrice: string;
  lastQty: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
  openTime: number;
  closeTime: number;
  firstId: number;
  lastId: number;
  count: number;
}

export interface BinanceKline {
  openTime: number;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  closeTime: number;
  quoteAssetVolume: string;
  numberOfTrades: number;
  takerBuyBaseAssetVolume: string;
  takerBuyQuoteAssetVolume: string;
  ignore: string;
}

export interface BinanceAccountInfo {
  feeTier: number;
  canTrade: boolean;
  canDeposit: boolean;
  canWithdraw: boolean;
  updateTime: number;
  totalInitialMargin: string;
  totalMaintMargin: string;
  totalWalletBalance: string;
  totalUnrealizedProfit: string;
  totalMarginBalance: string;
  totalPositionInitialMargin: string;
  totalOpenOrderInitialMargin: string;
  totalCrossWalletBalance: string;
  totalCrossUnPnl: string;
  availableBalance: string;
  maxWithdrawAmount: string;
  assets: BinanceAsset[];
  positions: BinancePosition[];
}

export interface BinanceAsset {
  asset: string;
  walletBalance: string;
  unrealizedProfit: string;
  marginBalance: string;
  maintMargin: string;
  initialMargin: string;
  positionInitialMargin: string;
  openOrderInitialMargin: string;
  maxWithdrawAmount: string;
  crossWalletBalance: string;
  crossUnPnl: string;
  availableBalance: string;
}

export interface BinancePosition {
  symbol: string;
  initialMargin: string;
  maintMargin: string;
  unrealizedProfit: string;
  positionInitialMargin: string;
  openOrderInitialMargin: string;
  leverage: string;
  isolated: boolean;
  entryPrice: string;
  maxNotional: string;
  positionSide: string;
  positionAmt: string;
  notional: string;
  isolatedWallet: string;
  updateTime: number;
}

export interface BinanceOrderResponse {
  orderId: number;
  symbol: string;
  status: string;
  clientOrderId: string;
  price: string;
  avgPrice: string;
  origQty: string;
  executedQty: string;
  cumQty: string;
  cumQuote: string;
  timeInForce: string;
  type: string;
  reduceOnly: boolean;
  closePosition: boolean;
  side: string;
  positionSide: string;
  stopPrice: string;
  workingType: string;
  priceProtect: boolean;
  origType: string;
  updateTime: number;
}

// GitHub API Types
export interface GitHubCommit {
  sha: string;
  node_id: string;
  commit: {
    author: {
      name: string;
      email: string;
      date: string;
    };
    committer: {
      name: string;
      email: string;
      date: string;
    };
    message: string;
    tree: {
      sha: string;
      url: string;
    };
    url: string;
    comment_count: number;
    verification: {
      verified: boolean;
      reason: string;
      signature: string | null;
      payload: string | null;
    };
  };
  url: string;
  html_url: string;
  comments_url: string;
  author: {
    login: string;
    id: number;
    node_id: string;
    avatar_url: string;
    gravatar_id: string;
    url: string;
    html_url: string;
    type: string;
  } | null;
  committer: {
    login: string;
    id: number;
    node_id: string;
    avatar_url: string;
    gravatar_id: string;
    url: string;
    html_url: string;
    type: string;
  } | null;
  parents: Array<{
    sha: string;
    url: string;
    html_url: string;
  }>;
}

export interface GitHubRepository {
  id: number;
  node_id: string;
  name: string;
  full_name: string;
  private: boolean;
  owner: {
    login: string;
    id: number;
  };
  html_url: string;
  description: string | null;
  fork: boolean;
  url: string;
  created_at: string;
  updated_at: string;
  pushed_at: string;
  git_url: string;
  ssh_url: string;
  clone_url: string;
  size: number;
  stargazers_count: number;
  watchers_count: number;
  language: string | null;
  has_issues: boolean;
  has_projects: boolean;
  has_downloads: boolean;
  has_wiki: boolean;
  has_pages: boolean;
  forks_count: number;
  open_issues_count: number;
  default_branch: string;
}

// Arkham API Types
export interface ArkhamFlowData {
  symbol: string;
  exchangeInflow: number;
  exchangeOutflow: number;
  netFlow: number;
  circulatingSupply: number;
  inflowPercent: number;
  outflowPercent: number;
  timestamp: number;
}

export interface ArkhamEntityBalance {
  entity: string;
  balance: number;
  balanceUsd: number;
  lastUpdated: number;
}

// Trade Execution Types

export interface TradeParams {
  symbol: string;
  side: 'LONG' | 'SHORT';
  quantity: number;
  leverage: number;
  stopLoss: number;
  takeProfit?: number;
  convictionScore: number;
  isolated: boolean;
}

export interface TradeDecision {
  shouldExecute: boolean;
  tradeParams?: TradeParams;
  rejectionReasons?: string[];
  agentResults: {
    researcher?: ResearchResult;
    analyst?: AnalysisResult;
    riskManager?: RiskResult;
  };
}

// Market Memory Types

export interface MarketConditions {
  symbol: string;
  indicators: Record<string, Indicators>;
  price: number;
  volume: number;
  timestamp: number;
}

export interface SimilarPattern {
  id: string;
  symbol: string;
  similarity: number;
  outcomeSummary: string;
  pnlPercent: number;
  indicatorsJson: Record<string, any>;
  createdAt: Date;
}

// Configuration Types

export interface TradingConfig {
  scanIntervalMs: number;
  volumeThreshold: number;
  riskPercentPerTrade: number;
  maxLeverage: number;
  minNotional: number;
  stopLossAtrMultiplier: number;
  convictionThreshold: number;
  commitThreshold: number;
  inflowThreshold: number;
}

export interface ApiEndpoints {
  binance: string;
  github: string;
  arkham: string;
}

// Error Types

export interface ApiError {
  code: string;
  message: string;
  statusCode?: number;
  details?: any;
}

export interface ValidationError {
  field: string;
  message: string;
  value?: any;
}
