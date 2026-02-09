# 🤖 GitHub Actions Setup - 24/7 Trading Bot

Your trading bot is now configured to run automatically every 5 minutes using GitHub Actions!

## ✅ What Was Created

- `.github/workflows/trading-bot.yml` - Workflow that triggers your asset scanner every 5 minutes

## 📋 Setup Steps

### 1. Push Your Code to GitHub

If you haven't already, initialize a git repo and push to GitHub:

```bash
# Initialize git (if not already done)
git init

# Add all files
git add .

# Commit
git commit -m "Add trading bot with GitHub Actions"

# Add your GitHub repo as remote (replace with your repo URL)
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git

# Push to GitHub
git push -u origin main
```

### 2. Add Supabase Secret to GitHub

1. Go to your GitHub repository
2. Click **Settings** → **Secrets and variables** → **Actions**
3. Click **New repository secret**
4. Add:
   - **Name**: `SUPABASE_ANON_KEY`
   - **Value**: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxeWVzem5ucmJqcmt1aWVrYXlrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA2NDg4MTcsImV4cCI6MjA4NjIyNDgxN30.-Y7aS6JTDJPDiMG7Qaihz9RILR_cmkD5YlT3KpZUeKc`
5. Click **Add secret**

### 3. Enable GitHub Actions

1. Go to your repo's **Actions** tab
2. If prompted, click **I understand my workflows, go ahead and enable them**
3. You should see "Trading Bot - Asset Scanner" workflow

### 4. Test It Manually (Optional)

Before waiting for the schedule:

1. Go to **Actions** tab
2. Click **Trading Bot - Asset Scanner**
3. Click **Run workflow** → **Run workflow**
4. Watch it execute in real-time!

## 🎯 How It Works

```
Every 5 minutes:
  ↓
GitHub Actions triggers
  ↓
Calls your asset-scanner function
  ↓
Scanner checks bot state
  ↓
If bot is "running":
  - Scans Binance for high-volume assets
  - Stores results in database
  - Updates last_scan timestamp
  ↓
If bot is "stopped":
  - Skips scan
  - Returns status message
```

## 📊 Monitoring

### View Execution History
1. Go to **Actions** tab in your GitHub repo
2. Click on any workflow run to see:
   - HTTP status codes
   - Response from your function
   - Execution time
   - Any errors

### Check Logs in Supabase
```sql
-- View recent scans
SELECT * FROM agent_logs 
WHERE agent_name = 'asset-scanner' 
ORDER BY created_at DESC 
LIMIT 10;

-- View scanned assets
SELECT * FROM assets 
ORDER BY scanned_at DESC 
LIMIT 20;
```

## ⚙️ Configuration

### Change Scan Frequency

Edit `.github/workflows/trading-bot.yml`:

```yaml
schedule:
  - cron: '*/5 * * * *'  # Every 5 minutes
  # - cron: '*/10 * * * *'  # Every 10 minutes
  # - cron: '0 * * * *'     # Every hour
  # - cron: '0 */6 * * *'   # Every 6 hours
```

### Disable Automatic Scanning

1. Go to **Actions** tab
2. Click **Trading Bot - Asset Scanner**
3. Click **⋯** (three dots) → **Disable workflow**

You can still trigger it manually!

## 🚀 Start Your Bot

Your bot is now set up to run 24/7, but it will only scan when the bot state is "running".

To start trading:

1. Open your dashboard: `http://localhost:3000`
2. Click **Start Bot**
3. GitHub Actions will automatically scan every 5 minutes
4. Check the `agent_logs` table to see activity

## 💰 Cost

**GitHub Actions is FREE for:**
- Public repositories: Unlimited minutes
- Private repositories: 2,000 minutes/month (plenty for this use case)

**Your usage**: ~8,640 minutes/month (running every 5 minutes)
- Public repo: ✅ Free
- Private repo: ⚠️ Exceeds free tier (consider making repo public or using Option 2)

## 🔒 Security Notes

- Your Supabase anon key is stored as a GitHub secret (encrypted)
- Never commit secrets directly to your code
- The anon key has limited permissions (RLS policies protect your data)

## 🐛 Troubleshooting

### Workflow Not Running?
- Check if GitHub Actions is enabled in your repo settings
- Verify the secret `SUPABASE_ANON_KEY` is set correctly
- Check the Actions tab for error messages

### Scanner Returning Errors?
- Verify your Edge Functions are deployed: `node check-backend.js`
- Check Supabase function logs: https://supabase.com/dashboard/project/gqyesznnrbjrkuiekayk/functions
- Ensure bot state is set to "running" in the dashboard

### Want to Stop It?
- Set bot state to "stopped" in dashboard (scans will skip)
- OR disable the workflow in GitHub Actions

## 📚 Next Steps

1. ✅ Push code to GitHub
2. ✅ Add Supabase secret
3. ✅ Test manual trigger
4. ✅ Start your bot from the dashboard
5. ✅ Monitor the Actions tab to see it running!

---

**Your trading bot is now autonomous!** 🎉

It will scan markets every 5 minutes, evaluate opportunities, and execute trades based on your agent consensus logic.
