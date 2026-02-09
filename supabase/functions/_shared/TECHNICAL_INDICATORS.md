# Technical Indicators Implementation

## Overview

This module implements all technical analysis indicators required by the Analyst Agent for multi-timeframe analysis.

## Implemented Indicators

### 1. VWAP (Volume-Weighted Average Price)

**Formula**: `VWAP = Σ(Typical Price × Volume) / Σ(Volume)`

Where Typical Price = `(High + Low + Close) / 3`

**Purpose**: Provides a volume-weighted average price that gives more weight to price levels with higher trading volume.

**Function**: `calculateVWAP(candles: OHLCV[]): number`

### 2. EMA 200 (200-period Exponential Moving Average)

**Formula**: `EMA = Price(t) × k + EMA(y) × (1 - k)`

Where `k = 2 / (N + 1)` and N = 200

**Purpose**: Identifies long-term trend direction. Price above EMA200 suggests uptrend, below suggests downtrend.

**Functions**:
- `calculateEMA(prices: number[], period: number): number`
- `calculateEMA200(candles: OHLCV[]): number`

### 3. Squeeze Momentum Indicator

**Components**:
- **Bollinger Bands**: SMA ± (Standard Deviation × 2)
- **Keltner Channels**: EMA ± (ATR × 1.5)

**Squeeze Detection**: Occurs when Bollinger Bands are inside Keltner Channels, indicating low volatility that often precedes significant price moves.

**Momentum Calculation**: Uses linear regression of price deviation from the average of BB middle and KC middle.

**Functions**:
- `calculateBollingerBands(prices: number[], period: number, multiplier: number)`
- `calculateKeltnerChannels(candles: OHLCV[], period: number, atrPeriod: number, multiplier: number)`
- `calculateSqueezeMomentum(candles: OHLCV[]): number`

**Returns**: Positive values indicate bullish momentum, negative values indicate bearish momentum.

### 4. ADX (Average Directional Index)

**Formula**: Complex calculation involving:
1. True Range (TR)
2. Directional Movement (+DM, -DM)
3. Directional Indicators (+DI, -DI)
4. Directional Index (DX)
5. Smoothed ADX

**Purpose**: Measures trend strength on a scale of 0-100. Values above 25 indicate a strong trend.

**Function**: `calculateADX(candles: OHLCV[], period: number): number`

**Threshold**: ADX ≥ 25 indicates strong trend (per Requirements 3.2)

## Supporting Calculations

### ATR (Average True Range)

**Formula**: Smoothed average of True Range values

Where True Range = `max(High - Low, |High - PrevClose|, |Low - PrevClose|)`

**Purpose**: Measures market volatility. Used in Keltner Channels and for stop-loss calculations.

**Function**: `calculateATR(candles: OHLCV[], period: number): number`

## Usage

### Calculate All Indicators

```typescript
import { calculateAllIndicators } from './technical-indicators.ts';

const candles = await fetchOHLCVData(symbol, timeframe);
const indicators = calculateAllIndicators(candles);

console.log(indicators);
// {
//   vwapAnchored: 104.56,
//   squeezeMomentum: 2.34,
//   adx: 32.5,
//   ema200: 103.21
// }
```

### Individual Indicators

```typescript
import {
  calculateVWAP,
  calculateEMA200,
  calculateSqueezeMomentum,
  calculateADX
} from './technical-indicators.ts';

const vwap = calculateVWAP(candles);
const ema200 = calculateEMA200(candles);
const momentum = calculateSqueezeMomentum(candles);
const adx = calculateADX(candles);
```

## Data Requirements

| Indicator | Minimum Candles Required |
|-----------|-------------------------|
| VWAP | 1 |
| EMA 200 | 200 |
| Squeeze Momentum | ~30 (depends on periods) |
| ADX | 28 (2 × period, default period=14) |
| **All Indicators** | **250** (safe minimum) |

## Multi-Timeframe Support

The indicators support multiple timeframes as required by Requirements 3.2:
- **15-minute**: Short-term signals
- **1-hour**: Medium-term signals  
- **4-hour**: Long-term signals

Each timeframe should be calculated independently:

```typescript
const indicators15m = calculateAllIndicators(candles15m);
const indicators1h = calculateAllIndicators(candles1h);
const indicators4h = calculateAllIndicators(candles4h);
```

## Error Handling

All functions throw descriptive errors for:
- Empty input arrays
- Insufficient data for calculation
- Zero volume (VWAP only)
- Invalid parameters

Example:
```typescript
try {
  const vwap = calculateVWAP(candles);
} catch (error) {
  console.error('VWAP calculation failed:', error.message);
}
```

## Testing

Comprehensive test suite covers:
- ✅ Correct calculations with known values
- ✅ Edge cases (minimum data, empty arrays)
- ✅ Error conditions
- ✅ Integration test for all indicators

Run tests:
```bash
deno test supabase/functions/_shared/technical-indicators.test.ts --allow-all
```

## Requirements Mapping

**Validates Requirements 3.2**:
- ✅ VWAP Anchored calculation
- ✅ Squeeze Momentum indicator (Bollinger Bands + Keltner Channels)
- ✅ ADX calculation with threshold of 25
- ✅ EMA 200 calculation
- ✅ Support for multiple timeframes (15m, 1h, 4h)

## Next Steps

These indicators will be integrated into the **Analyst Agent** (Task 7) to:
1. Fetch OHLCV data from Binance for each timeframe
2. Calculate indicators for each timeframe
3. Generate conviction scores based on multi-timeframe alignment
4. Apply threshold (score ≥ 60) to approve/veto trades
