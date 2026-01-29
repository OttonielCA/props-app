# NBA Prop Scanner - V2 Technical Handover

## 1. Project Mission
This application is a **Systematic Trading Terminal for Sports Assets**. It is designed to identify and surface **Positive Expected Value (+EV)** NBA player prop bets by comparing proprietary mathematical projections with aggregated market odds.

The V2 architecture is a **Cloud-Native SaaS Platform** with multi-user capabilities, featuring a high-performance quant engine and a compounding bankroll simulator.

---

## 2. Technical Stack
- **Frontend**: Next.js 14+ (App Router), TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, Framer Motion.
- **Backend**: Python 3.13 FastAPI.
- **Database (Hybrid Model)**: 
    - **Supabase (PostgreSQL)**: Stores "Business Data" (Live Bets, History, User Profiles, System Config).
    - **SQLite (Local)**: Stores "Cache Data" (Player Logs, ID Maps) for sub-millisecond retrieval.
- **Authentication**: Custom Supabase Auth flow with **Invite-Only enforcement** and Role-Based Access Control (RBAC).
- **Deployment**: 
    - **Frontend**: Vercel (serverless)
    - **Backend**: Render (Web Service with gunicorn)
    - **Free Tier Optimized**: Economic mode for testing, Production mode for live

---

## 3. The Winning Strategy (Quant Engine)

### A. Probability Model: Normal Distribution
The engine has transitioned from Poisson to a **Normal (Gaussian Distribution)**. 
- **Volatility**: It calculates the actual **Standard Deviation ($\sigma$)** of a player's last 15 games. This accounts for "consistency" (e.g., a high-variance player vs. a steady role player).
- **Recency Weighting**: Uses **Exponential Decay** (factor 0.8) where the most recent game is ~3x more influential than the 10th game.

### B. Matchup Intelligence: Opponent Adjustment
- Projections are dynamically adjusted by the **Opponent's Defensive Rating**. 
- The system fetches league-wide defensive stats and applies a multiplier (0.85x to 1.15x) based on how well the opponent defends that specific stat (PTS, REB, AST).

### C. Strategy Guardrails & Signaling
To maximize profitability and minimize market "noise," the system implements tiered filtering and visual signaling:
- **Scanner Filter (>2% Edge)**: The backend scanner only saves and surfaces bets to the "Live/Upcoming" feeds if they have a predicted edge of at least **2%**.
- **High Confidence Signal (🔥 25%+ Edge)**: Bets with an extreme mathematical advantage (25% or higher) are automatically tagged with a pulsating **"High Confidence"** badge in the UI.
- **Backtesting Threshold (>8% Edge)**: The "My Edge" performance tab focuses exclusively on **Elite signals** (equivalent to >8% Kelly fraction) to simulate the performance of a disciplined strategy.

---

## 4. Invite-Only Ecosystem (Referral System)

The app is protected by a mandatory referral mechanism to ensure controlled growth and exclusivity.

### A. The Signup Gate
- Users **cannot** create an account without a valid, unique **Referral Code**.
- The signup form validates the code against the `profiles` table in Supabase via an RPC function (`is_referral_code_valid`) before allowing `auth.signUp` to proceed.

### B. Automated Code Generation
- Every new user is automatically assigned a unique 8-character alphanumeric referral code (e.g., `B3A7F92C`) upon creation.
- This is handled by a PostgreSQL trigger function (`handle_new_user`) and a generator function (`generate_referral_code`).
- New users are linked to their referrer via the `referred_by` column in the `profiles` table.

---

## 5. "Dumb-Friendly" Data Architecture

### A. Snapshot Settlement (`historical_bets` table)
To ensure the frontend is lightning-fast and "multi-user ready," the system saves a **Full Financial Snapshot** when a bet is settled:
- **`unit_profit`**: Stores the result in units (e.g., +0.92 for a win, -1.0 for a loss).
- **`model_projection` & `model_edge`**: Persists the model's exact state at the time of the bet.

### B. Rolling Performance vs. Lifetime Stats
The system distinguishes between long-term volume and short-term trends:
- **Lifetime Count**: The "History" tab displays the total number of bets ever settled.
- **Rolling Window**: Performance metrics (Hit Rate, ROI, Net Wins) are calculated using a **Rolling 100-bet window**. This gives users a "real-time" view of the model's current edge.

---

## 6. System Configuration & Runtime Controls

### A. `system_config` Table (Singleton Pattern)
A new table stores runtime configuration that can be modified without code changes:
- **`app_env`**: Mode selector (`production`, `economic`, `custom`)
- **`odds_api_key`**: TheOddsAPI key (can be swapped from frontend)
- **`scan_interval_seconds`**: Idle scan interval (default: 300s for economic)
- **`scan_interval_live_seconds`**: Live games scan interval (default: 60s)
- **`max_games_per_scan`**: Limit games processed per cycle (default: 3-20)
- **Thresholds**: `min_edge_threshold`, `high_confidence_threshold`, `backtest_edge_threshold`

### B. Three-Mode System
The scanner operates in three distinct modes controlled from the admin terminal:

| Mode | Scan Interval | Max Games | Use Case |
|------|--------------|-----------|----------|
| **⚡ Production** | 60s | 10-20 | Premium API plan, aggressive scanning |
| **🐢 Economic** | 300s | 3 | Free tier, conserves API credits |
| **⚙️ Custom** | User-defined | User-defined | Fine-tuned manual control |

**Preset Behavior**: Production/Economic load preset values and lock manual controls. Custom mode enables full manual configuration.

**Note on Live Override**: If any game is scheduled to start within **2 hours**, the system automatically overrides the Economic interval (300s) and switches to `scan_interval_live_seconds` (usually 60s) to capture pre-game line movements.

### C. Admin Terminal Engine (SystemConsole)
- **Visibility**: Completely hidden from non-admin users (role-based rendering)
- **Location**: Fixed bottom-center terminal with Logs/Config tabs
- **Controls**: 
  - Start/Stop/Restart engine
  - Three-mode selector with visual indicators
  - API key input with mask/unmask toggle
  - Scan interval and max games sliders (Custom mode only)
  - Real-time credit counter and next-scan countdown

### D. Config Cache Invalidation
The backend maintains a 30-second config cache to reduce DB load. When admin saves changes:
1. Config is written to Supabase
2. `clear_config_cache()` is called immediately
3. Scanner fetches fresh config on next cycle
4. Changes take effect within seconds (not 30s delay)

---

## 7. System Resilience & Reliability

### A. NBA API Connection (Spoofing & Throttling)
To prevent `stats.nba.com` from blocking the engine (Read Timed Out errors), the following are implemented in `backend/services/nba.py`:
- **Browser-Like Headers**: Full header spoofing (User-Agent, Referer, etc.) to mimic human traffic.
- **Throttle & Jitter**: Random delays (1.2s to 2.5s) between requests and a 30s timeout with 3-tier retries.

### B. API Key Management with Caching
TheOddsAPI key is now managed through the frontend:
- **Storage**: Stored in `system_config` table (service-role only access)
- **Caching**: 60-second cache in `backend/services/odds.py` to reduce DB calls
- **Hot Swapping**: Change key without restarting backend (cache auto-refreshes)
- **Fallback**: Environment variable `ODDS_API_KEY` as backup

### C. Database Utility Scripts
- `python backend/verify_signals.py`: Audits the entire database and segments win rates by signal strength.
- `python backend/cleanup_db.py`: Purges legacy "Poisson-era" noise or low-edge bets from the history.

---

## 8. Frontend UX: Apple-Style Control Suite

### A. Custom Auth Experience
The default Supabase Auth UI has been replaced with a custom-built, high-fidelity Signup/Login flow that supports the Referral system and matches the app's premium aesthetic.

### B. Integrated Control Pill
The Search functionality is integrated directly into the `TabsList` pill. It expands seamlessly when clicked, maintaining a single horizontal line for all dashboard controls.

### C. The Command Center (Vault)
Each user has a personalized "Vault" tab where they can:
- View and **Copy their Referral Code** to invite others.
- Manage their active bankroll for Kelly Criterion calculations.
- Monitor their personal "Performance Pulse" (Hit Rate, Wins, etc.).

---

## 9. Setup Instructions

### A. Environment Variables
```bash
# Backend (.env)
ODDS_API_KEY=...
GOOGLE_API_KEY=...
SUPABASE_URL=...
SUPABASE_KEY=...
AUTO_START_ENGINE=true # Optional

# Frontend (.env.local)
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### B. Database Migration
Run the full `supabase_schema.sql` in the Supabase SQL Editor. 

**Critical Tables**:
1. **`profiles`**: Must have `role` (TEXT), `referral_code` (TEXT UNIQUE), `referred_by` (UUID)
2. **`system_config`**: Singleton table for runtime settings (id=1)
3. **`latest_bets`**: Live scanner feed
4. **`historical_bets`**: Settled bets with snapshots

**Critical Functions**:
- `generate_referral_code()`: Generates unique 8-char codes
- `is_referral_code_valid()`: Validates referral codes
- `handle_new_user()`: Trigger for new user signup

**Setting First Admin**:
```sql
UPDATE profiles SET role = 'admin' WHERE id = 'your-user-uuid';
```

### C. Deployment Checklist

#### Render (Backend)
1. Connect GitHub repo to Render
2. Set environment variables in Render dashboard
3. Start command: `gunicorn -w 4 -k uvicorn.workers.UvicornWorker main:app`
4. Build command: `pip install -r requirements.txt`

#### Vercel (Frontend)
1. Connect GitHub repo to Vercel
2. Set environment variables in Vercel dashboard
3. Framework preset: Next.js
4. Build command: `npm run build`

#### Supabase
1. Run `supabase_schema.sql` in SQL Editor
2. Set first user as admin (see above)
3. Configure Row Level Security policies

---

## 10. API Endpoints

### System Config
- `GET /api/system/config` - Get current config (API key masked for non-admins)
- `POST /api/system/config` - Update config (admin only, clears cache automatically)
- `POST /api/system/config/refresh-api-key` - Force refresh API key cache

### Engine Control
- `POST /api/system/mode/{play|stop|restart}` - Control scanner state
- `POST /api/system/limit/{number}` - Set bet limit
- `GET /api/system/status` - Get real-time status

### Data
- `GET /api/today/value-bets` - Get live value bets
- `GET /api/bets/history` - Get settled bet history
- `GET /api/system/backtesting` - Get backtesting stats

---

## 11. Key Implementation Details

### Supabase Auth Token Handling
The frontend extracts tokens from Supabase v2's localStorage format:
```javascript
// Key pattern: sb-<project-ref>-auth-token
// JSON format: { access_token: "...", refresh_token: "..." }
```

### Config Cache Strategy
- **TTL**: 30 seconds for config, 60 seconds for API key
- **Invalidation**: Automatic on config save, manual via endpoint
- **Fallback**: Environment variables if DB config unavailable

### Mode Switching Logic
```python
if app_env == 'production':
    scan_interval = 60
    max_games = 10
elif app_env == 'economic':
    scan_interval = 300
    max_games = 3
else:  # custom
    use values from system_config
```

---

## 12. Future Roadmap
- [ ] **Multi-Sport**: Add MLB/NHL support to `services/odds.py`.
- [ ] **Notification Engine**: Webhooks for "Whale Bets" (>10% edge).
- [ ] **Mobile App**: Wrap the frontend in Capacitor.
- [ ] **Credit Dashboard**: Real-time OddsAPI credit usage tracking.
- [ ] **Advanced Backtesting**: Custom date range selection for simulations.

---

## 13. V2.1 Architecture Updates (Landing Page & Dashboard)

### A. Frontend Structure Split
The application has been restructured to separate the marketing front from the trading terminal:
- **Landing Page (`/`)**: A public-facing, high-conversion page featuring:
    - **Mock Terminal**: A "Live Preview" of the app showing realistic data rows without exposing real-time API data.
    - **Dynamic Background**: An animated grid simulation.
    - **Conditional CTA**: Shows "Member Login" or "Enter Terminal" based on auth state.
- **Dashboard (`/dashboard`)**: The protected trading application (formerly at `/`).
    - **Access Control**: Automatically redirects unauthenticated users to `/login`.
    - **Auth Flow**: Login/Signup now redirects successful users to `/dashboard`.

### B. Component Updates
- **`MockTerminal`**: Located in `frontend/app/page.tsx`, this component simulates the `ValueBetTable` for marketing purposes.
- **`BackgroundGrid`**: A CSS-in-JS optimized component for the landing page background.

### C. Backend Scanner Logic Clarification
- **Live Game Override**: The scanner is designed to prioritize data freshness over credit saving when games are imminent. 
- If any game is starting in **< 2 hours**, the system forces the scan interval to `scan_interval_live_seconds` (default 60s), even if the system is in "Economic" mode (which normally defaults to 300s). This ensures users don't miss pre-game volatility.
