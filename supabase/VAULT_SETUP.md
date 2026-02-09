# Supabase Vault Configuration

This document explains how to configure the required secrets in Supabase Vault for the Autonomous Trading Cluster.

## Required Secrets

The following secrets must be configured in Supabase Vault before deploying the Edge Functions:

### Binance API Keys (Testnet)
- `BINANCE_TESTNET_API_KEY` - Your Binance Testnet API key
- `BINANCE_TESTNET_API_SECRET` - Your Binance Testnet API secret

### Binance API Keys (Mainnet)
- `BINANCE_API_KEY` - Your Binance production API key
- `BINANCE_API_SECRET` - Your Binance production API secret

### GitHub API
- `GITHUB_TOKEN` - GitHub personal access token for repository analysis

### Arkham API
- `ARKHAM_API_KEY` - Arkham Intelligence API key for on-chain data

### Optional Configuration
- `VOLUME_THRESHOLD` - Minimum 24-hour volume for asset filtering (default: 50000000)
- `SCAN_INTERVAL_MS` - Asset scanning interval in milliseconds (default: 300000)
- `RISK_PERCENT_PER_TRADE` - Risk percentage per trade (default: 2.0)

## Setup Instructions

### Using Supabase CLI

1. **Install Supabase CLI** (if not already installed):
   ```bash
   npm install -g supabase
   ```

2. **Login to Supabase**:
   ```bash
   supabase login
   ```

3. **Link your project**:
   ```bash
   supabase link --project-ref your-project-ref
   ```

4. **Set secrets**:
   ```bash
   # Binance Testnet
   supabase secrets set BINANCE_TESTNET_API_KEY=your_testnet_api_key
   supabase secrets set BINANCE_TESTNET_API_SECRET=your_testnet_api_secret

   # Binance Mainnet (use with caution!)
   supabase secrets set BINANCE_API_KEY=your_mainnet_api_key
   supabase secrets set BINANCE_API_SECRET=your_mainnet_api_secret

   # GitHub
   supabase secrets set GITHUB_TOKEN=your_github_token

   # Arkham
   supabase secrets set ARKHAM_API_KEY=your_arkham_api_key

   # Optional configuration
   supabase secrets set VOLUME_THRESHOLD=50000000
   supabase secrets set SCAN_INTERVAL_MS=300000
   supabase secrets set RISK_PERCENT_PER_TRADE=2.0
   ```

5. **Verify secrets are set**:
   ```bash
   supabase secrets list
   ```

### Using Supabase Dashboard

1. Navigate to your project in the Supabase Dashboard
2. Go to **Settings** → **Vault**
3. Click **New Secret** for each required secret
4. Enter the secret name and value
5. Click **Save**

## Getting API Keys

### Binance API Keys

**Testnet:**
1. Visit https://testnet.binancefuture.com/
2. Register for a testnet account
3. Go to API Management
4. Create a new API key
5. Enable "Futures" permissions
6. Save the API key and secret securely

**Mainnet:**
1. Visit https://www.binance.com/
2. Log in to your account
3. Go to API Management
4. Create a new API key
5. Enable "Futures" permissions
6. Configure IP whitelist for security
7. Save the API key and secret securely

⚠️ **Warning**: Mainnet keys control real funds. Use with extreme caution!

### GitHub Personal Access Token

1. Visit https://github.com/settings/tokens
2. Click **Generate new token** → **Generate new token (classic)**
3. Give it a descriptive name (e.g., "Trading Bot - Repo Analysis")
4. Select scopes:
   - `public_repo` (for public repositories)
   - `repo` (if you need access to private repositories)
5. Click **Generate token**
6. Copy the token immediately (you won't see it again)

### Arkham API Key

1. Visit https://platform.arkhamintelligence.com/
2. Sign up or log in
3. Navigate to API settings
4. Generate a new API key
5. Copy the API key

## Security Best Practices

1. **Never commit secrets to version control**
2. **Use testnet for development and testing**
3. **Rotate API keys regularly**
4. **Use IP whitelisting on Binance API keys when possible**
5. **Monitor API key usage for suspicious activity**
6. **Set appropriate permissions on API keys (read-only where possible)**
7. **Use separate API keys for testnet and mainnet**
8. **Store backup copies of API keys in a secure password manager**

## Verifying Configuration

After setting up the secrets, you can verify they're accessible by deploying and testing the Edge Functions:

```bash
# Deploy Edge Functions
supabase functions deploy orchestrator
supabase functions deploy asset-scanner

# Test the status endpoint
curl https://your-project-ref.supabase.co/functions/v1/orchestrator/status

# Test the asset scanner
curl -X POST https://your-project-ref.supabase.co/functions/v1/asset-scanner
```

If secrets are missing or incorrect, you'll see error messages in the function logs:

```bash
supabase functions logs orchestrator
supabase functions logs asset-scanner
```

## Troubleshooting

### "Missing Binance API credentials" Error
- Verify secrets are set: `supabase secrets list`
- Check secret names match exactly (case-sensitive)
- Ensure you're using the correct mode (testnet vs mainnet)

### "Authentication failed" Error
- Verify API keys are valid and not expired
- Check API key permissions include "Futures"
- Verify IP whitelist settings (if configured)

### "Rate limit exceeded" Error
- GitHub: Wait for rate limit to reset (1 hour)
- Binance: Reduce request frequency
- Arkham: Implement request throttling

## Environment Variables in Edge Functions

The secrets are automatically available as environment variables in Edge Functions via `Deno.env.get()`:

```typescript
const apiKey = Deno.env.get("BINANCE_TESTNET_API_KEY");
const apiSecret = Deno.env.get("BINANCE_TESTNET_API_SECRET");
```

No additional configuration is needed in the Edge Function code.
