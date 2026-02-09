# Testing Setup Guide

This project uses Deno for running tests on Supabase Edge Functions code.

## Installing Deno

### Windows (PowerShell)

Run this command in PowerShell:

```powershell
irm https://deno.land/install.ps1 | iex
```

After installation, restart your terminal or add Deno to your PATH:
```powershell
$env:Path += ";$env:USERPROFILE\.deno\bin"
```

### macOS/Linux

```bash
curl -fsSL https://deno.land/install.sh | sh
```

### Verify Installation

```bash
deno --version
```

## Running Tests

Once Deno is installed, you can run tests:

```bash
# Run all tests
deno task test

# Run tests in watch mode
deno task test:watch

# Run specific test file
deno test --allow-all supabase/functions/_shared/error-handling.test.ts
```

## Test Structure

- **Unit Tests**: Test specific functionality with known inputs
- **Property-Based Tests**: Test properties that should hold across all inputs (using fast-check)

Property-based tests run 100 iterations with randomly generated inputs to ensure correctness.

## Current Test Status

### Completed Tests

- ✓ Property 3: Exponential backoff on API failures (not yet run - requires Deno installation)
  - Location: `supabase/functions/_shared/error-handling.test.ts`
  - Validates: Requirements 1.5

## Next Steps

1. Install Deno using the instructions above
2. Run `deno task test` to execute all tests
3. Verify all tests pass before proceeding with implementation
