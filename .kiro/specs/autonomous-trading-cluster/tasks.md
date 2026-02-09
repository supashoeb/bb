# Implementation Plan

- [x] 1. Set up Supabase database schema and configuration





  - Create database migration file with all tables (bot_config, assets, asset_metadata, trades, agent_logs, market_memory)
  - Enable pgvector extension for vector similarity search
  - Configure Row Level Security policies for all tables
  - Enable Realtime subscriptions on trades and agent_logs tables
  - Create database indexes for performance optimization
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

- [x] 2. Implement shared types and utilities





  - [x] 2.1 Create TypeScript type definitions


    - Define Trade, AgentLog, MarketMemory, BotConfig interfaces
    - Define agent decision types (APPROVE, VETO)
    - Define API response types for Binance, GitHub, Arkham
    - _Requirements: 11.1, 11.2, 11.3_
  
  - [x] 2.2 Implement error handling utilities


    - Create exponential backoff retry function
    - Implement circuit breaker class for external APIs
    - Create structured logging utility
    - _Requirements: 1.5_
  
  - [x] 2.3 Write property test for exponential backoff



    - **Property 3: Exponential backoff on API failures**
    - **Validates: Requirements 1.5**

- [x] 3. Implement BaseAgent abstract class and agent registry




  - [x] 3.1 Create BaseAgent abstract class


    - Define abstract methods: analyze(), decide(), log()
    - Implement shared logging functionality
    - Add timeout handling (10 seconds per agent)
    - _Requirements: 12.1_
  
  - [x] 3.2 Implement agent registry


    - Create registry to dynamically load agent instances
    - Support agent registration and lookup
    - _Requirements: 12.4_

- [-] 4. Implement Asset Scanner



  - [x] 4.1 Create Binance API client wrapper


    - Implement connection to Binance Futures API
    - Add support for testnet and mainnet endpoints
    - Handle API authentication with keys from Supabase Vault
    - _Requirements: 1.1, 8.3, 8.4, 13.4_
  
  - [x] 4.2 Implement asset scanning logic


    - Fetch all USDT futures pairs from Binance
    - Filter assets by 24-hour volume threshold ($50M)
    - Persist filtered assets to database with timestamps
    - _Requirements: 1.1, 1.2, 1.3_
  
  - [x] 4.3 Write property test for volume filtering


    - **Property 1: Volume filtering correctness**
    - **Validates: Requirements 1.2**
  
  - [-] 4.4 Write property test for asset persistence

    - **Property 2: Asset persistence completeness**
    - **Validates: Requirements 1.3**

- [x] 5. Implement Researcher Agent




  - [x] 5.1 Create GitHub API client


    - Implement GitHub commits API integration
    - Add rate limit handling and caching (1 hour TTL)
    - _Requirements: 2.1_
  
  - [x] 5.2 Create Arkham API client


    - Implement Arkham on-chain flow data integration
    - Add graceful degradation when API unavailable
    - _Requirements: 2.3_
  
  - [x] 5.3 Implement Researcher Agent logic


    - Extend BaseAgent class
    - Implement fundamental analysis (commits, on-chain flows)
    - Apply VETO rules (commits < 5, inflow > 1%)
    - Return decision with metadata
    - _Requirements: 2.2, 2.4, 2.5, 12.2_
  
  - [x] 5.4 Write property test for commit VETO rule


    - **Property 4: Researcher VETO on low commit activity**
    - **Validates: Requirements 2.2**
  
  - [x] 5.5 Write property test for inflow VETO rule


    - **Property 5: Researcher VETO on high exchange inflow**
    - **Validates: Requirements 2.4**

- [x] 6. Implement technical indicator calculations





  - [x] 6.1 Implement VWAP Anchored calculation


    - Calculate volume-weighted average price
    - Support multiple timeframes (15m, 1h, 4h)
    - _Requirements: 3.2_
  
  - [x] 6.2 Implement Squeeze Momentum indicator

    - Calculate Bollinger Bands and Keltner Channels
    - Determine squeeze state and momentum
    - _Requirements: 3.2_
  
  - [x] 6.3 Implement ADX calculation

    - Calculate Average Directional Index
    - Apply threshold of 25 for trend strength
    - _Requirements: 3.2_
  
  - [x] 6.4 Implement EMA 200 calculation

    - Calculate 200-period exponential moving average
    - _Requirements: 3.2_

- [x] 7. Implement Analyst Agent





  - [x] 7.1 Create multi-timeframe analysis engine


    - Fetch OHLCV data from Binance for 15m, 1h, 4h timeframes
    - Calculate all indicators for each timeframe
    - _Requirements: 3.1, 3.2_
  
  - [x] 7.2 Implement conviction score calculation

    - Apply weighted scoring (15m=0.2, 1h=0.3, 4h=0.5)
    - Calculate signal alignment across timeframes
    - Generate final conviction score (0-100)
    - Apply threshold (score >= 60 to approve)
    - _Requirements: 3.3, 3.4, 3.5, 12.2_
  
  - [x] 7.3 Write property test for conviction score bounds


    - **Property 6: Conviction score bounds**
    - **Validates: Requirements 3.3**
  
  - [x] 7.4 Write property test for multi-timeframe alignment

    - **Property 7: Multi-timeframe alignment increases conviction**
    - **Validates: Requirements 3.4**
  
  - [x] 7.5 Write property test for low conviction VETO

    - **Property 8: Analyst VETO on low conviction**
    - **Validates: Requirements 3.5**

- [x] 8. Implement Risk Manager Agent





  - [x] 8.1 Implement ATR calculation


    - Calculate Average True Range for volatility measurement
    - _Requirements: 4.4_
  
  - [x] 8.2 Implement position sizing algorithm


    - Calculate position size based on account balance and risk percent (2%)
    - Apply compounding sizing logic
    - _Requirements: 4.1_
  
  - [x] 8.3 Implement risk constraint validation


    - Enforce minimum notional value ($5.10)
    - Enforce maximum leverage (10x)
    - Calculate stop-loss using 2.5 × ATR
    - Return VETO if constraints violated
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 12.2_
  
  - [x] 8.4 Write property test for position size scaling


    - **Property 9: Position size scales with balance**
    - **Validates: Requirements 4.1**
  
  - [x] 8.5 Write property test for minimum notional


    - **Property 10: Minimum notional enforcement**
    - **Validates: Requirements 4.2**
  
  - [x] 8.6 Write property test for maximum leverage


    - **Property 11: Maximum leverage enforcement**
    - **Validates: Requirements 4.3**
  
  - [x] 8.7 Write property test for stop-loss formula


    - **Property 12: Stop-loss distance formula**
    - **Validates: Requirements 4.4**
  
  - [x] 8.8 Write property test for constraint VETO


    - **Property 13: Risk Manager VETO on constraint violations**
    - **Validates: Requirements 4.5**

- [x] 9. Implement market memory system





  - [x] 9.1 Create embedding generation utility


    - Generate 384-dimensional vectors from market conditions
    - Use indicator values and market context as input
    - _Requirements: 6.4_
  
  - [x] 9.2 Implement vector similarity search

    - Query market_memory table using pgvector
    - Find similar historical patterns using cosine similarity
    - Return matches with PnL outcomes
    - _Requirements: 6.1, 6.2_
  
  - [x] 9.3 Implement high-risk pattern detection

    - Check if similar patterns resulted in losses > 5%
    - Flag opportunities as high-risk when detected
    - _Requirements: 6.3_
  
  - [x] 9.4 Implement memory record creation

    - Generate embedding after trade completion
    - Store with outcome summary and PnL percentage
    - _Requirements: 6.4, 6.5_
  
  - [x] 9.5 Write property test for high-risk flagging


    - **Property 17: High-risk flagging on historical losses**
    - **Validates: Requirements 6.3**
  
  - [x] 9.6 Write property test for memory completeness


    - **Property 18: Market memory completeness**
    - **Validates: Requirements 6.4, 6.5**

- [x] 10. Implement Orchestrator core logic





  - [x] 10.1 Implement consensus evaluation


    - Query all agents sequentially (Researcher, Analyst, Risk Manager)
    - Abort trade if any agent returns VETO
    - Log rejection reasons to database
    - _Requirements: 5.1, 5.2_
  
  - [x] 10.2 Implement trade execution

    - Execute trade via Binance API with Isolated Margin flag
    - Persist trade record to database with all fields
    - Handle trade confirmation and errors
    - _Requirements: 5.3, 5.4, 5.5_
  
  - [x] 10.3 Integrate market memory into decision flow

    - Query similar patterns before trade execution
    - Log high-risk flags when detected
    - _Requirements: 6.1, 6.2, 6.3_
  
  - [x] 10.4 Write property test for consensus requirement


    - **Property 14: Consensus requirement for execution**
    - **Validates: Requirements 5.2**
  
  - [x] 10.5 Write property test for isolated margin flag


    - **Property 15: Isolated margin flag on all trades**
    - **Validates: Requirements 5.4**
  
  - [x] 10.6 Write property test for trade persistence


    - **Property 16: Trade persistence after execution**
    - **Validates: Requirements 5.5**

- [x] 11. Implement bot lifecycle management




  - [x] 11.1 Implement bot state management


    - Create functions to read/write bot state to database
    - Support state transitions (stopped, running, paused)
    - _Requirements: 14.5, 14.6_
  
  - [x] 11.2 Implement scanning loop


    - Create scheduled loop that runs at configured interval
    - Scan assets and evaluate opportunities
    - Respect bot state (only run when state = 'running')
    - _Requirements: 1.4_
  
  - [x] 11.3 Implement panic-close functionality


    - Close all open positions at market price
    - Complete within 5 seconds
    - Log all closed positions
    - _Requirements: 10.3, 10.4, 10.5_
  
  - [x] 11.4 Write property test for bot state round-trip


    - **Property 23: Bot state persistence round-trip**
    - **Validates: Requirements 14.5, 14.6**
  
  - [x] 11.5 Write property test for panic close timing


    - **Property 22: Panic close timing**
    - **Validates: Requirements 10.4**

- [x] 12. Implement agent logging system




  - [x] 12.1 Create logging utility


    - Log all agent decisions to agent_logs table
    - Include agent name, level, message, metadata
    - Add stack traces for ERROR-level logs
    - _Requirements: 7.1, 7.2, 7.4_
  
  - [x] 12.2 Write property test for logging completeness


    - **Property 19: Agent decision logging completeness**
    - **Validates: Requirements 7.1, 7.2**
  
  - [x] 12.3 Write property test for error stack traces


    - **Property 20: Error logs include stack traces**
    - **Validates: Requirements 7.4**

- [x] 13. Deploy Supabase Edge Functions





  - [x] 13.1 Create orchestrator Edge Function


    - Implement HTTP endpoints (start, stop, pause, panic-close, set-mode, status)
    - Wire up orchestrator logic
    - _Requirements: 13.2_
  
  - [x] 13.2 Create asset scanner Edge Function


    - Implement scheduled scanning logic
    - _Requirements: 13.2_
  
  - [x] 13.3 Configure Supabase Vault secrets


    - Store Binance API keys (testnet and mainnet)
    - Store GitHub and Arkham API keys
    - _Requirements: 13.4_
  
  - [x] 13.4 Write property test for correct API endpoints by mode


    - **Property 21: Correct API endpoints by mode**
    - **Validates: Requirements 8.3, 8.4**

- [ ] 14. Checkpoint - Ensure all backend tests pass




  - Ensure all tests pass, ask the user if questions arise.

- [x] 15. Initialize Next.js dashboard project






  - [x] 15.1 Set up Next.js 15 project with TypeScript

    - Initialize project with App Router
    - Configure Tailwind CSS
    - Install Shadcn UI components
    - _Requirements: 13.1_
  

  - [x] 15.2 Configure Supabase client

    - Set up Supabase client with environment variables
    - Configure authentication (anon key)
    - _Requirements: 13.3_

- [x] 16. Implement dashboard layout and navigation




  - [x] 16.1 Create main layout component


    - Implement responsive layout with header and sidebar
    - Add navigation structure
    - _Requirements: 9.1_
  
  - [x] 16.2 Create status indicator component


    - Display current bot state (running, stopped, paused)
    - Display current mode (testnet, mainnet)
    - _Requirements: 8.5, 9.6_

- [x] 17. Implement bot control components






  - [x] 17.1 Create BotControls component

    - Implement start, stop, pause buttons
    - Call orchestrator Edge Function endpoints
    - Disable controls based on bot state
    - _Requirements: 9.7, 14.1, 14.2, 14.3, 14.4_
  

  - [x] 17.2 Create ModeToggle component

    - Implement testnet/mainnet toggle
    - Send mode update to orchestrator
    - Display current mode prominently
    - _Requirements: 8.1, 8.2, 8.5_
  

  - [x] 17.3 Create PanicCloseButton component

    - Implement panic-close button with warning styling
    - Add confirmation dialog
    - Send panic-close request to orchestrator
    - Display confirmation message with closed positions
    - _Requirements: 10.1, 10.2, 10.3, 10.5_
  

  - [x] 17.4 Write property test for control state matching

    - **Property 24: Control state matches bot state**
    - **Validates: Requirements 14.4**

- [ ] 18. Implement real-time data subscriptions
  - [ ] 18.1 Create Supabase Realtime hooks
    - Set up subscription to trades table
    - Set up subscription to agent_logs table
    - Handle real-time updates
    - _Requirements: 9.3, 9.4_
  
  - [ ] 18.2 Implement data fetching utilities
    - Fetch initial data on page load
    - Query bot state from database
    - _Requirements: 14.6_

- [ ] 19. Implement PnL chart component
  - [ ] 19.1 Create PnLChart component
    - Use Recharts library for visualization
    - Aggregate closed trades for PnL calculation
    - Display daily/weekly/monthly views
    - Update in real-time via Supabase subscription
    - _Requirements: 9.1, 9.4_

- [ ] 20. Implement agent consensus feed
  - [ ] 20.1 Create AgentConsensusFeed component
    - Display last 50 agent decisions
    - Show agent name, decision (APPROVE/VETO), reason
    - Update in real-time via Supabase subscription
    - _Requirements: 9.2, 9.4_

- [ ] 21. Implement open positions display
  - [ ] 21.1 Create OpenPositions component
    - Query open trades from database
    - Display entry price, current price, unrealized PnL
    - Update prices in real-time
    - _Requirements: 9.5_

- [ ] 22. Implement error handling and loading states
  - [ ] 22.1 Add error boundaries
    - Catch and display errors gracefully
    - Log errors to console
  
  - [ ] 22.2 Add loading states
    - Show loading indicators during data fetching
    - Handle empty states

- [ ] 23. Deploy dashboard to Vercel
  - [ ] 23.1 Configure Vercel deployment
    - Set up Vercel project
    - Configure environment variables
    - Deploy to production
    - _Requirements: 13.1_

- [ ] 24. Final checkpoint - End-to-end testing
  - Ensure all tests pass, ask the user if questions arise.
