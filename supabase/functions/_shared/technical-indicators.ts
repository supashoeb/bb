/**
 * Technical Indicators Module
 * 
 * Implements technical analysis indicators for the Analyst Agent:
 * - VWAP Anchored (Volume-Weighted Average Price)
 * - Squeeze Momentum (Bollinger Bands + Keltner Channels)
 * - ADX (Average Directional Index)
 * - EMA 200 (200-period Exponential Moving Average)
 * 
 * Requirements: 3.2
 */

import { OHLCV } from './types.ts';

/**
 * Calculate VWAP (Volume-Weighted Average Price)
 * 
 * VWAP = Σ(Price × Volume) / Σ(Volume)
 * where Price = (High + Low + Close) / 3
 * 
 * @param candles - Array of OHLCV candles
 * @returns VWAP value
 */
export function calculateVWAP(candles: OHLCV[]): number {
  if (candles.length === 0) {
    throw new Error('Cannot calculate VWAP: empty candles array');
  }

  let cumulativePV = 0;
  let cumulativeVolume = 0;

  for (const candle of candles) {
    const typicalPrice = (candle.high + candle.low + candle.close) / 3;
    cumulativePV += typicalPrice * candle.volume;
    cumulativeVolume += candle.volume;
  }

  if (cumulativeVolume === 0) {
    throw new Error('Cannot calculate VWAP: total volume is zero');
  }

  return cumulativePV / cumulativeVolume;
}

/**
 * Calculate EMA (Exponential Moving Average)
 * 
 * EMA = Price(t) × k + EMA(y) × (1 - k)
 * where k = 2 / (N + 1)
 * 
 * @param prices - Array of prices
 * @param period - EMA period (e.g., 200)
 * @returns EMA value
 */
export function calculateEMA(prices: number[], period: number): number {
  if (prices.length === 0) {
    throw new Error('Cannot calculate EMA: empty prices array');
  }

  if (prices.length < period) {
    throw new Error(`Cannot calculate EMA: need at least ${period} prices, got ${prices.length}`);
  }

  // Calculate initial SMA for the first EMA value
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += prices[i];
  }
  let ema = sum / period;

  // Calculate multiplier
  const k = 2 / (period + 1);

  // Calculate EMA for remaining prices
  for (let i = period; i < prices.length; i++) {
    ema = prices[i] * k + ema * (1 - k);
  }

  return ema;
}

/**
 * Calculate EMA 200
 * 
 * @param candles - Array of OHLCV candles (must have at least 200 candles)
 * @returns EMA 200 value
 */
export function calculateEMA200(candles: OHLCV[]): number {
  const closePrices = candles.map(c => c.close);
  return calculateEMA(closePrices, 200);
}

/**
 * Calculate True Range for a single candle
 * 
 * TR = max(High - Low, |High - PrevClose|, |Low - PrevClose|)
 * 
 * @param current - Current candle
 * @param previous - Previous candle
 * @returns True Range value
 */
function calculateTrueRange(current: OHLCV, previous: OHLCV): number {
  const highLow = current.high - current.low;
  const highPrevClose = Math.abs(current.high - previous.close);
  const lowPrevClose = Math.abs(current.low - previous.close);

  return Math.max(highLow, highPrevClose, lowPrevClose);
}

/**
 * Calculate ATR (Average True Range)
 * 
 * @param candles - Array of OHLCV candles
 * @param period - ATR period (default: 14)
 * @returns ATR value
 */
export function calculateATR(candles: OHLCV[], period: number = 14): number {
  if (candles.length < period + 1) {
    throw new Error(`Cannot calculate ATR: need at least ${period + 1} candles, got ${candles.length}`);
  }

  const trueRanges: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    trueRanges.push(calculateTrueRange(candles[i], candles[i - 1]));
  }

  // Calculate initial ATR as SMA of true ranges
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += trueRanges[i];
  }
  let atr = sum / period;

  // Calculate smoothed ATR
  for (let i = period; i < trueRanges.length; i++) {
    atr = (atr * (period - 1) + trueRanges[i]) / period;
  }

  return atr;
}

/**
 * Calculate Bollinger Bands
 * 
 * Middle Band = SMA(period)
 * Upper Band = Middle Band + (stdDev × multiplier)
 * Lower Band = Middle Band - (stdDev × multiplier)
 * 
 * @param prices - Array of prices
 * @param period - Period for SMA (default: 20)
 * @param multiplier - Standard deviation multiplier (default: 2)
 * @returns Object with upper, middle, and lower bands
 */
export function calculateBollingerBands(
  prices: number[],
  period: number = 20,
  multiplier: number = 2
): { upper: number; middle: number; lower: number } {
  if (prices.length < period) {
    throw new Error(`Cannot calculate Bollinger Bands: need at least ${period} prices, got ${prices.length}`);
  }

  // Calculate SMA (middle band)
  const recentPrices = prices.slice(-period);
  const sum = recentPrices.reduce((acc, price) => acc + price, 0);
  const middle = sum / period;

  // Calculate standard deviation
  const squaredDiffs = recentPrices.map(price => Math.pow(price - middle, 2));
  const variance = squaredDiffs.reduce((acc, val) => acc + val, 0) / period;
  const stdDev = Math.sqrt(variance);

  // Calculate bands
  const upper = middle + (stdDev * multiplier);
  const lower = middle - (stdDev * multiplier);

  return { upper, middle, lower };
}

/**
 * Calculate Keltner Channels
 * 
 * Middle Line = EMA(period)
 * Upper Channel = EMA + (ATR × multiplier)
 * Lower Channel = EMA - (ATR × multiplier)
 * 
 * @param candles - Array of OHLCV candles
 * @param period - Period for EMA (default: 20)
 * @param atrPeriod - Period for ATR (default: 10)
 * @param multiplier - ATR multiplier (default: 1.5)
 * @returns Object with upper, middle, and lower channels
 */
export function calculateKeltnerChannels(
  candles: OHLCV[],
  period: number = 20,
  atrPeriod: number = 10,
  multiplier: number = 1.5
): { upper: number; middle: number; lower: number } {
  if (candles.length < Math.max(period, atrPeriod + 1)) {
    throw new Error(`Cannot calculate Keltner Channels: insufficient candles`);
  }

  const closePrices = candles.map(c => c.close);
  const middle = calculateEMA(closePrices, period);
  const atr = calculateATR(candles, atrPeriod);

  const upper = middle + (atr * multiplier);
  const lower = middle - (atr * multiplier);

  return { upper, middle, lower };
}

/**
 * Calculate Squeeze Momentum Indicator
 * 
 * Squeeze occurs when Bollinger Bands are inside Keltner Channels
 * Momentum is calculated using linear regression of (close - average of BB middle and KC middle)
 * 
 * @param candles - Array of OHLCV candles
 * @param bbPeriod - Bollinger Bands period (default: 20)
 * @param kcPeriod - Keltner Channels period (default: 20)
 * @param kcAtrPeriod - Keltner Channels ATR period (default: 10)
 * @returns Squeeze momentum value (positive = bullish, negative = bearish)
 */
export function calculateSqueezeMomentum(
  candles: OHLCV[],
  bbPeriod: number = 20,
  kcPeriod: number = 20,
  kcAtrPeriod: number = 10
): number {
  if (candles.length < Math.max(bbPeriod, kcPeriod, kcAtrPeriod + 1)) {
    throw new Error('Cannot calculate Squeeze Momentum: insufficient candles');
  }

  const closePrices = candles.map(c => c.close);
  
  // Calculate Bollinger Bands
  const bb = calculateBollingerBands(closePrices, bbPeriod);
  
  // Calculate Keltner Channels
  const kc = calculateKeltnerChannels(candles, kcPeriod, kcAtrPeriod);

  // Check if squeeze is on (BB inside KC)
  const squeezeOn = bb.lower > kc.lower && bb.upper < kc.upper;

  // Calculate momentum using linear regression
  const lookback = Math.min(20, candles.length);
  const values: number[] = [];
  
  for (let i = candles.length - lookback; i < candles.length; i++) {
    const close = candles[i].close;
    const highest = Math.max(...candles.slice(Math.max(0, i - bbPeriod), i + 1).map(c => c.high));
    const lowest = Math.min(...candles.slice(Math.max(0, i - bbPeriod), i + 1).map(c => c.low));
    const midline = (highest + lowest) / 2;
    const avgBBKC = (bb.middle + kc.middle) / 2;
    
    values.push(close - avgBBKC);
  }

  // Simple linear regression to get momentum
  const n = values.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumX2 += i * i;
  }

  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  
  // Return momentum (slope represents direction and strength)
  // Multiply by 100 to make it more readable
  return slope * 100;
}

/**
 * Calculate Directional Movement
 * 
 * +DM = current high - previous high (if positive and > -DM, else 0)
 * -DM = previous low - current low (if positive and > +DM, else 0)
 * 
 * @param current - Current candle
 * @param previous - Previous candle
 * @returns Object with plusDM and minusDM
 */
function calculateDirectionalMovement(
  current: OHLCV,
  previous: OHLCV
): { plusDM: number; minusDM: number } {
  const upMove = current.high - previous.high;
  const downMove = previous.low - current.low;

  let plusDM = 0;
  let minusDM = 0;

  if (upMove > downMove && upMove > 0) {
    plusDM = upMove;
  }

  if (downMove > upMove && downMove > 0) {
    minusDM = downMove;
  }

  return { plusDM, minusDM };
}

/**
 * Calculate ADX (Average Directional Index)
 * 
 * ADX measures trend strength (0-100)
 * Values above 25 indicate strong trend
 * 
 * @param candles - Array of OHLCV candles
 * @param period - ADX period (default: 14)
 * @returns ADX value
 */
export function calculateADX(candles: OHLCV[], period: number = 14): number {
  if (candles.length < period * 2) {
    throw new Error(`Cannot calculate ADX: need at least ${period * 2} candles, got ${candles.length}`);
  }

  const trueRanges: number[] = [];
  const plusDMs: number[] = [];
  const minusDMs: number[] = [];

  // Calculate TR, +DM, -DM for each period
  for (let i = 1; i < candles.length; i++) {
    trueRanges.push(calculateTrueRange(candles[i], candles[i - 1]));
    const dm = calculateDirectionalMovement(candles[i], candles[i - 1]);
    plusDMs.push(dm.plusDM);
    minusDMs.push(dm.minusDM);
  }

  // Calculate smoothed TR, +DM, -DM
  let smoothedTR = trueRanges.slice(0, period).reduce((a, b) => a + b, 0);
  let smoothedPlusDM = plusDMs.slice(0, period).reduce((a, b) => a + b, 0);
  let smoothedMinusDM = minusDMs.slice(0, period).reduce((a, b) => a + b, 0);

  const diPlus: number[] = [];
  const diMinus: number[] = [];

  for (let i = period; i < trueRanges.length; i++) {
    smoothedTR = smoothedTR - smoothedTR / period + trueRanges[i];
    smoothedPlusDM = smoothedPlusDM - smoothedPlusDM / period + plusDMs[i];
    smoothedMinusDM = smoothedMinusDM - smoothedMinusDM / period + minusDMs[i];

    const diPlusValue = smoothedTR !== 0 ? (smoothedPlusDM / smoothedTR) * 100 : 0;
    const diMinusValue = smoothedTR !== 0 ? (smoothedMinusDM / smoothedTR) * 100 : 0;

    diPlus.push(diPlusValue);
    diMinus.push(diMinusValue);
  }

  // Calculate DX and ADX
  const dx: number[] = [];
  for (let i = 0; i < diPlus.length; i++) {
    const sum = diPlus[i] + diMinus[i];
    const dxValue = sum !== 0 ? (Math.abs(diPlus[i] - diMinus[i]) / sum) * 100 : 0;
    dx.push(dxValue);
  }

  // Calculate ADX as smoothed average of DX
  if (dx.length < period) {
    throw new Error('Insufficient data to calculate ADX');
  }

  let adx = dx.slice(0, period).reduce((a, b) => a + b, 0) / period;

  for (let i = period; i < dx.length; i++) {
    adx = (adx * (period - 1) + dx[i]) / period;
  }

  return adx;
}

/**
 * Calculate all indicators for a given timeframe
 * 
 * @param candles - Array of OHLCV candles
 * @returns Object with all indicator values
 */
export function calculateAllIndicators(candles: OHLCV[]): {
  vwapAnchored: number;
  squeezeMomentum: number;
  adx: number;
  ema200: number;
} {
  return {
    vwapAnchored: calculateVWAP(candles),
    squeezeMomentum: calculateSqueezeMomentum(candles),
    adx: calculateADX(candles),
    ema200: calculateEMA200(candles),
  };
}
