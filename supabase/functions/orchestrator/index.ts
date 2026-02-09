import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { Orchestrator } from "../_shared/orchestrator.ts";
import { getBotState, updateBotState } from "../_shared/bot-state.ts";
import { panicClose } from "../_shared/panic-close.ts";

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

    // Parse URL to determine endpoint
    const url = new URL(req.url);
    const path = url.pathname.split("/").pop();

    // Note: Orchestrator is not used in these simple control endpoints
    // It's only needed for the full consensus evaluation flow

    switch (path) {
      case "start": {
        // Start the bot
        const currentState = await getBotState(supabase);
        if (currentState.state === "running") {
          return new Response(
            JSON.stringify({ error: "Bot is already running" }),
            {
              status: 400,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            }
          );
        }

        await updateBotState(supabase, "running");

        return new Response(
          JSON.stringify({
            success: true,
            message: "Bot started successfully",
            state: "running",
          }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      case "stop": {
        // Stop the bot
        await updateBotState(supabase, "stopped");

        return new Response(
          JSON.stringify({
            success: true,
            message: "Bot stopped successfully",
            state: "stopped",
          }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      case "pause": {
        // Pause the bot
        const currentState = await getBotState(supabase);
        if (currentState.state !== "running") {
          return new Response(
            JSON.stringify({ error: "Bot is not running" }),
            {
              status: 400,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            }
          );
        }

        await updateBotState(supabase, "paused");

        return new Response(
          JSON.stringify({
            success: true,
            message: "Bot paused successfully",
            state: "paused",
          }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      case "panic-close": {
        // Close all open positions immediately
        const startTime = Date.now();
        const closedPositions = await panicClose(supabase);
        const duration = Date.now() - startTime;

        return new Response(
          JSON.stringify({
            success: true,
            message: `Closed ${closedPositions.length} positions in ${duration}ms`,
            closedPositions,
            duration,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      case "set-mode": {
        // Set trading mode (testnet or mainnet)
        const body = await req.json();
        const { mode } = body;

        if (!mode || !["testnet", "mainnet"].includes(mode)) {
          return new Response(
            JSON.stringify({
              error: "Invalid mode. Must be 'testnet' or 'mainnet'",
            }),
            {
              status: 400,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            }
          );
        }

        // Update mode in bot_config
        const { error } = await supabase
          .from("bot_config")
          .update({ mode, updated_at: new Date().toISOString() })
          .eq("id", (await getBotState(supabase)).id);

        if (error) {
          throw error;
        }

        return new Response(
          JSON.stringify({
            success: true,
            message: `Mode set to ${mode}`,
            mode,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      case "status": {
        // Get current bot status
        const state = await getBotState(supabase);

        // Get open positions count
        const { count: openPositions } = await supabase
          .from("trades")
          .select("*", { count: "exact", head: true })
          .eq("status", "open");

        return new Response(
          JSON.stringify({
            state: state.state,
            mode: state.mode,
            lastScan: state.lastScan,
            openPositions: openPositions || 0,
            config: state.configJson,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      default:
        return new Response(
          JSON.stringify({
            error: "Invalid endpoint",
            availableEndpoints: [
              "start",
              "stop",
              "pause",
              "panic-close",
              "set-mode",
              "status",
            ],
          }),
          {
            status: 404,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
    }
  } catch (error) {
    console.error("Error in orchestrator function:", error);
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
