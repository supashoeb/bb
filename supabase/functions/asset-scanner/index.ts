import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { AssetScanner } from "../_shared/asset-scanner.ts";
import { BinanceClient } from "../_shared/binance-client.ts";
import { getBotState } from "../_shared/bot-state.ts";
import { logAgentDecision } from "../_shared/logging.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Initialize Supabase client
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Check bot state - only scan if running
    const botState = await getBotState(supabase);
    
    if (botState.state !== "running") {
      await logAgentDecision(
        supabase,
        "asset-scanner",
        "INFO",
        `Skipping scan - bot state is ${botState.state}`,
        { state: botState.state }
      );

      return new Response(
        JSON.stringify({
          success: true,
          message: `Scan skipped - bot is ${botState.state}`,
          state: botState.state,
        }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Get bot mode to determine which API to use
    const mode = botState.mode || "testnet";

    // Get Binance API credentials
    const apiKey = mode === "mainnet"
      ? Deno.env.get("BINANCE_API_KEY")
      : Deno.env.get("BINANCE_TESTNET_API_KEY");
    
    const apiSecret = mode === "mainnet"
      ? Deno.env.get("BINANCE_API_SECRET")
      : Deno.env.get("BINANCE_TESTNET_API_SECRET");

    if (!apiKey || !apiSecret) {
      throw new Error(`Missing Binance API credentials for ${mode} mode`);
    }

    // Get volume threshold from environment or use default
    const volumeThreshold = parseFloat(
      Deno.env.get("VOLUME_THRESHOLD") || "50000000"
    );

    // Initialize Binance client
    const binanceClient = new BinanceClient(
      apiKey,
      apiSecret,
      mode as "testnet" | "mainnet"
    );

    // Initialize asset scanner
    const scanner = new AssetScanner(
      binanceClient,
      supabaseUrl,
      supabaseKey,
      volumeThreshold
    );

    await logAgentDecision(
      supabase,
      "asset-scanner",
      "INFO",
      `Starting asset scan with volume threshold $${volumeThreshold.toLocaleString()}`,
      { volumeThreshold, mode }
    );

    // Scan assets
    const startTime = Date.now();
    const assets = await scanner.scanAssets();
    const duration = Date.now() - startTime;

    await logAgentDecision(
      supabase,
      "asset-scanner",
      "INFO",
      `Scan completed: ${assets.length} assets found in ${duration}ms`,
      {
        assetCount: assets.length,
        duration,
        volumeThreshold,
        mode,
      }
    );

    // Update last_scan timestamp in bot_config
    await supabase
      .from("bot_config")
      .update({ last_scan: new Date().toISOString() })
      .eq("id", botState.id);

    return new Response(
      JSON.stringify({
        success: true,
        message: `Scan completed: ${assets.length} assets found`,
        assetCount: assets.length,
        duration,
        assets: assets.map((a) => ({
          symbol: a.symbol,
          volume24h: a.volume24h,
          lastPrice: a.lastPrice,
        })),
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error in asset-scanner function:", error);

    // Try to log the error
    try {
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const supabase = createClient(supabaseUrl, supabaseKey);

      await logAgentDecision(
        supabase,
        "asset-scanner",
        "ERROR",
        `Asset scan failed: ${error.message}`,
        {
          error: error.message,
          stack: error.stack,
        }
      );
    } catch (logError) {
      console.error("Failed to log error:", logError);
    }

    return new Response(
      JSON.stringify({
        error: error.message || "Internal server error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
