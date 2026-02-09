# Requirements Document

## Introduction

Sovereign Infinity v2026 is a fully autonomous multi-agent trading cluster designed to execute cryptocurrency futures trades on Binance with full-stack visibility. The system employs specialized agents (Researcher, Analyst, Risk Manager) that collaborate to identify, validate, and execute trading opportunities while maintaining strict risk controls. The platform provides real-time monitoring through a Next.js dashboard and persists all trading data, agent decisions, and market memory in Supabase for analysis and learning.

## Glossary

- **Trading_Cluster**: The complete autonomous system comprising multiple specialized agents, orchestrator, database, and user interface
- **Orchestrator**: The backend coordination service running on Supabase Edge Functions that manages agent lifecycle, message passing, and trade execution
- **Researcher_Agent**: An agent responsible for validating fundamental project health via GitHub activity and on-chain flow analysis
- **Analyst_Agent**: An agent that performs multi-timeframe technical analysis and generates conviction scores
- **Risk_Manager_Agent**: An agent that calculates position sizing, leverage limits, and stop-loss parameters
- **Supabase_Database**: PostgreSQL database with pgvector extension hosted on Supabase for storing trades, logs, and embeddings
- **Dashboard**: Next.js 15 web application providing real-time visualization of trades, agent consensus, and system controls
- **Asset_Scanner**: Component that dynamically fetches tradeable pairs from Binance Futures API based on volume criteria
- **Memory_Recall**: System capability to query historical similar market conditions before executing trades
- **Conviction_Score**: Numerical value (0-100) representing agent confidence in a trading opportunity
- **Testnet_Mode**: Paper trading environment using Binance Testnet API for risk-free validation
- **Mainnet_Mode**: Live trading environment using real Binance Futures API with actual capital
- **VETO**: Agent decision to reject a trading opportunity based on fundamental concerns

## Requirements

### Requirement 1

**User Story:** As a system operator, I want the Trading_Cluster to dynamically discover tradeable assets, so that the system can adapt to changing market conditions without manual configuration.

#### Acceptance Criteria

1. WHEN the Asset_Scanner executes, THE Trading_Cluster SHALL fetch all Binance Futures USDT pairs via the Binance API
2. WHEN filtering assets, THE Asset_Scanner SHALL include only pairs with 24-hour volume exceeding $50,000,000
3. WHEN the asset list is updated, THE Trading_Cluster SHALL persist the filtered pairs to the Supabase_Database with timestamp
4. THE Asset_Scanner SHALL execute on a configurable interval defined in environment configuration
5. WHEN the Binance API returns an error, THE Asset_Scanner SHALL log the failure and retry with exponential backoff

### Requirement 2

**User Story:** As a system operator, I want the Researcher_Agent to validate project fundamentals, so that the Trading_Cluster avoids assets with deteriorating development activity or suspicious on-chain flows.

#### Acceptance Criteria

1. WHEN evaluating an asset, THE Researcher_Agent SHALL query the GitHub Commits API for the associated project repository
2. IF weekly commits are fewer than 5, THEN THE Researcher_Agent SHALL return a VETO decision
3. WHEN on-chain data is available, THE Researcher_Agent SHALL query Arkham API for exchange inflow and outflow data
4. IF exchange inflow exceeds 1% of circulating supply, THEN THE Researcher_Agent SHALL return a VETO decision
5. WHEN all fundamental checks pass, THE Researcher_Agent SHALL return an approval signal with metadata

### Requirement 3

**User Story:** As a system operator, I want the Analyst_Agent to perform multi-timeframe technical analysis, so that the Trading_Cluster can identify high-probability trading setups.

#### Acceptance Criteria

1. WHEN analyzing an asset, THE Analyst_Agent SHALL calculate indicators across 15-minute, 1-hour, and 4-hour timeframes
2. THE Analyst_Agent SHALL compute VWAP Anchored, Squeeze Momentum, ADX with threshold 25, and EMA 200 for each timeframe
3. WHEN generating a signal, THE Analyst_Agent SHALL produce a weighted Conviction_Score between 0 and 100
4. THE Analyst_Agent SHALL assign higher weight to signals with multi-timeframe alignment
5. WHEN the Conviction_Score is below 60, THE Analyst_Agent SHALL reject the trading opportunity

### Requirement 4

**User Story:** As a system operator, I want the Risk_Manager_Agent to calculate position sizing dynamically, so that the Trading_Cluster compounds gains while protecting capital.

#### Acceptance Criteria

1. WHEN calculating position size, THE Risk_Manager_Agent SHALL use a compounding sizing algorithm based on current account balance
2. THE Risk_Manager_Agent SHALL enforce a minimum notional value of $5.10 per trade
3. THE Risk_Manager_Agent SHALL enforce a maximum leverage of 10x for any position
4. WHEN setting stop-loss levels, THE Risk_Manager_Agent SHALL use 2.5 times the Average True Range (ATR)
5. IF position size violates any risk constraint, THEN THE Risk_Manager_Agent SHALL return a VETO decision

### Requirement 5

**User Story:** As a system operator, I want the Orchestrator to coordinate agent decisions, so that trades are only executed when all agents reach consensus.

#### Acceptance Criteria

1. WHEN evaluating a trading opportunity, THE Orchestrator SHALL query the Researcher_Agent, Analyst_Agent, and Risk_Manager_Agent sequentially
2. IF any agent returns a VETO decision, THEN THE Orchestrator SHALL abort the trade and log the rejection reason
3. WHEN all agents approve, THE Orchestrator SHALL execute the trade via the Binance Futures API
4. THE Orchestrator SHALL use the Isolated Margin flag for all Binance API trade execution calls
5. WHEN a trade is executed, THE Orchestrator SHALL persist the trade record to the Supabase_Database trades table

### Requirement 6

**User Story:** As a system operator, I want the Trading_Cluster to query historical market memory, so that the system avoids repeating past losing patterns.

#### Acceptance Criteria

1. WHEN considering a trade entry, THE Orchestrator SHALL query the market_memory table in Supabase_Database for similar conditions
2. THE Orchestrator SHALL use pgvector similarity search on embedding vectors to find historical matches
3. IF similar past trades resulted in losses exceeding 5%, THEN THE Orchestrator SHALL flag the opportunity as high-risk
4. WHEN a trade completes, THE Trading_Cluster SHALL generate an embedding vector of market conditions and store it in market_memory
5. THE Trading_Cluster SHALL include outcome summary (win/loss, PnL percentage) with each memory record

### Requirement 7

**User Story:** As a system operator, I want comprehensive logging of all agent decisions, so that I can audit system behavior and improve agent logic.

#### Acceptance Criteria

1. WHEN any agent makes a decision, THE Trading_Cluster SHALL persist a log entry to the agent_logs table in Supabase_Database
2. THE Trading_Cluster SHALL include agent name, log level (INFO, WARNING, ERROR), message, and metadata in each log entry
3. THE Trading_Cluster SHALL enable Supabase Realtime subscriptions on the agent_logs table
4. WHEN log level is ERROR, THE Trading_Cluster SHALL include full stack trace in metadata
5. THE Trading_Cluster SHALL retain agent logs for a minimum of 90 days

### Requirement 8

**User Story:** As a system operator, I want to toggle between Testnet and Mainnet modes from the Dashboard, so that I can validate system behavior without risking real capital.

#### Acceptance Criteria

1. THE Dashboard SHALL provide a mode toggle control with "testnet" and "mainnet" options
2. WHEN the mode is changed via Dashboard, THE Dashboard SHALL send a configuration update to the Orchestrator
3. WHEN TRADING_MODE is "testnet", THE Trading_Cluster SHALL use Binance Testnet API endpoints
4. WHEN TRADING_MODE is "mainnet", THE Trading_Cluster SHALL use Binance production API endpoints
5. THE Dashboard SHALL display the current active mode with prominent visual indicator

### Requirement 9

**User Story:** As a trader, I want a real-time dashboard showing PnL and agent activity, so that I can monitor system performance and control the bot.

#### Acceptance Criteria

1. THE Dashboard SHALL display a real-time PnL chart aggregating all closed trades from the Supabase_Database
2. THE Dashboard SHALL display an Agent Consensus Feed showing the latest decisions from each agent
3. THE Dashboard SHALL subscribe to Supabase Realtime channels for trades and agent_logs tables
4. WHEN new data arrives, THE Dashboard SHALL update visualizations without requiring page refresh
5. THE Dashboard SHALL display current open positions with entry price, current price, and unrealized PnL
6. THE Dashboard SHALL display the current bot status (running, stopped, paused)
7. THE Dashboard SHALL provide start and stop controls for the Trading_Cluster

### Requirement 10

**User Story:** As a trader, I want a panic-close button on the dashboard, so that I can immediately exit all positions in emergency situations.

#### Acceptance Criteria

1. THE Dashboard SHALL display a clearly labeled panic-close button with warning styling
2. WHEN the panic-close button is clicked, THE Dashboard SHALL prompt for confirmation before proceeding
3. WHEN confirmed, THE Dashboard SHALL send a webhook request to the Orchestrator to close all open positions
4. THE Orchestrator SHALL close all positions at market price via the Binance API within 5 seconds
5. WHEN positions are closed, THE Dashboard SHALL display a confirmation message with closed position details

### Requirement 11

**User Story:** As a system architect, I want the Supabase_Database to store trades, logs, and market memory, so that the system has persistent state and learning capability.

#### Acceptance Criteria

1. THE Supabase_Database SHALL contain a trades table with columns: id, symbol, side, entry, exit, pnl, conviction_score, timestamp
2. THE Supabase_Database SHALL contain an agent_logs table with columns: id, agent_name, level, message, metadata
3. THE Supabase_Database SHALL contain a market_memory table with columns: id, symbol, embedding_vector, outcome_summary
4. THE Supabase_Database SHALL enable the pgvector extension for vector similarity operations
5. THE Supabase_Database SHALL enable Realtime subscriptions on trades and agent_logs tables

### Requirement 12

**User Story:** As a developer, I want the Orchestrator built with a modular BaseAgent class, so that new agent types can be added without modifying core logic.

#### Acceptance Criteria

1. THE Orchestrator SHALL define a BaseAgent abstract class with methods: analyze, decide, and log
2. THE Researcher_Agent, Analyst_Agent, and Risk_Manager_Agent SHALL inherit from BaseAgent
3. WHEN adding a new agent type, THE Orchestrator SHALL require only implementing the BaseAgent interface
4. THE Orchestrator SHALL maintain an agent registry that dynamically loads agent instances
5. THE Orchestrator SHALL use Python asyncio for concurrent agent execution

### Requirement 13

**User Story:** As a system operator, I want the Dashboard hosted on Vercel and backend on Supabase Edge Functions, so that the system is serverless and scalable.

#### Acceptance Criteria

1. THE Dashboard SHALL be deployable to Vercel with a single command
2. THE Orchestrator SHALL run as Supabase Edge Functions with Deno runtime
3. THE Dashboard SHALL communicate with the Orchestrator via Supabase Edge Function endpoints
4. THE Trading_Cluster SHALL use Supabase Vault for secure storage of API keys
5. THE Edge Functions SHALL have access to Supabase_Database without additional authentication

### Requirement 14

**User Story:** As a system operator, I want full bot control from the Dashboard, so that I can manage the Trading_Cluster without backend access.

#### Acceptance Criteria

1. THE Dashboard SHALL provide a start button that invokes the Orchestrator to begin trading operations
2. THE Dashboard SHALL provide a stop button that gracefully shuts down all trading operations
3. THE Dashboard SHALL provide a pause button that halts new trade entries while maintaining existing positions
4. WHEN the bot is stopped, THE Dashboard SHALL display all active controls as disabled except the start button
5. THE Dashboard SHALL persist bot state (running, stopped, paused) in the Supabase_Database
6. WHEN the Dashboard loads, THE Dashboard SHALL read and display the current bot state from Supabase_Database
