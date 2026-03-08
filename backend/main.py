from fastapi import FastAPI, HTTPException, BackgroundTasks, Request, Depends, status
from fastapi.security import OAuth2PasswordBearer
from fastapi.middleware.cors import CORSMiddleware
from services.nba import get_player_gamelog, find_player_id_by_name, DB_PATH, get_player_team_name, get_cached_player_info, save_player_info, get_team_defense_factor
from services.odds import get_nba_events, get_nba_game_odds, get_prop_key
from services.analytics import calculate_weighted_stats, calculate_normal_probability, calculate_ev, kelly_criterion, generate_bet_explanation
from services.db import save_bet_to_supabase, get_active_bets_supabase, clear_active_bets_supabase, get_pending_bets_supabase, save_history_supabase, get_history_supabase, get_all_history_supabase, get_history_for_stats, get_history_count_supabase, get_user_from_token, get_user_bankroll, update_user_bankroll, get_user_profile, get_system_config, update_system_config, is_user_admin
from models import ValueBet, ValueBetsResponse, OddsPoint, BacktestResponse, BacktestPoint
from datetime import datetime, timezone, timedelta
from pydantic import BaseModel
from typing import List, Optional
import asyncio
import sqlite3
import json
import time
import logging
import os

# Silence Uvicorn Access Logs
logging.getLogger("uvicorn.access").setLevel(logging.WARNING)

app = FastAPI(title="NBA Player Props Value Bets")

@app.get("/")
def read_root():
    return {"status": "ok", "message": "NBA Prop Scanner Backend is Running"}

# CORS Configuration
ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "https://localhost:3000",
]
FRONTEND_URL = os.getenv("FRONTEND_URL")
if FRONTEND_URL:
    ALLOWED_ORIGINS.append(FRONTEND_URL)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)

MARKET_STAT_MAP = {
    "player_points": "PTS",
    "player_rebounds": "REB",
    "player_assists": "AST",
    "player_threes": "FG3M",
    "player_steals": "STL",
    "player_blocks": "BLK",
    "player_turnovers": "TOV"
}

# --- SYSTEM STATE & LOGGING ---
LAST_REQUEST_TIME = datetime.now(timezone.utc)
HIBERNATION_TIMEOUT = 120 
IS_STOPPED = os.getenv("AUTO_START_ENGINE", "false").lower() != "true"
IS_SCANNING = False
BET_LIMIT = 50 
STARTUP_TIME = datetime.now(timezone.utc)
LAST_SCHEDULE_SYNC = datetime.now(timezone.utc) - timedelta(hours=1)
CACHED_EVENTS = []

SYSTEM_LOGS = []
TOTAL_CREDITS_USED = 0
NEXT_SCAN_TIME = datetime.now(timezone.utc)
REMAINING_SECONDS_ON_STOP = 0

SESSION_STATS = {
    "15m": {"bets": 0, "avg_edge": 0.0},
    "4h": {"bets": 0, "avg_edge": 0.0},
    "1d": {"bets": 0, "avg_edge": 0.0},
    "1w": {"bets": 0, "avg_edge": 0.0},
    "1m": {"bets": 0, "avg_edge": 0.0}
}

# Concurrency Control
nba_semaphore = asyncio.Semaphore(3)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token", auto_error=False)

async def get_current_user(token: str = Depends(oauth2_scheme)):
    if not token:
        # Allow unauthenticated access for some read-only parts if needed, 
        # but for bankroll/private stuff we need a user.
        # For system status (scanning state), maybe public is fine?
        # But bankroll is in system status. 
        return None
    
    user = get_user_from_token(token)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user

class SystemStatus(BaseModel):
    mode: str
    is_hibernating: bool
    is_stopped: bool
    is_scanning: bool
    credits_used: int
    logs: List[str]
    next_scan_in: int
    session_stats: dict
    bet_limit: int
    bankroll: float
    app_env: str
    scan_interval_seconds: int
    max_games_per_scan: int

class BankrollUpdate(BaseModel):
    bankroll: float

class ConfigUpdate(BaseModel):
    app_env: Optional[str] = None
    odds_api_key: Optional[str] = None
    scan_interval_seconds: Optional[int] = None
    scan_interval_live_seconds: Optional[int] = None
    max_games_per_scan: Optional[int] = None
    event_sync_interval_seconds: Optional[int] = None
    min_edge_threshold: Optional[float] = None
    high_confidence_threshold: Optional[float] = None
    backtest_edge_threshold: Optional[float] = None

def clear_config_cache():
    """Clear the config cache to force reload on next fetch."""
    global _cached_config, _last_config_fetch
    _cached_config = None
    _last_config_fetch = 0
    print("[Config] Cache cleared - will reload on next request")

def add_log(message: str, credit_cost: int = 0, style: str = "default"):
    global TOTAL_CREDITS_USED
    timestamp = datetime.now().strftime("%H:%M:%S")
    if style == "header": log_entry = f"┌── {message.upper()} ──"
    elif style == "footer": log_entry = f"└{'─' * 20} {message.upper()} ──"
    elif style == "info": log_entry = f"│ ℹ️ {message}"
    elif style == "success": log_entry = f"│ ✅ {message}"
    elif style == "error": log_entry = f"│ ❌ {message}"
    else: log_entry = f"│ 📡 {message}"
    if credit_cost > 0:
        TOTAL_CREDITS_USED += credit_cost
        log_entry += f" (-{credit_cost}c)"
    SYSTEM_LOGS.append(log_entry)
    if len(SYSTEM_LOGS) > 100: SYSTEM_LOGS.pop(0)
    print(f"[{timestamp}] {log_entry}")

@app.middleware("http")
async def update_last_request_time(request: Request, call_next):
    global LAST_REQUEST_TIME
    if "/api/system/status" not in request.url.path:
        LAST_REQUEST_TIME = datetime.now(timezone.utc)
    return await call_next(request)

# --- LOCAL DB HELPERS (For Cache & Settings) ---

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def update_performance_stats():
    # TODO: Fetch from Supabase history?
    # For now, simplistic approximation or query Supabase
    # Getting aggregation from Supabase every refresh might be slow.
    # Leaving as placeholder or reset for now.
    pass

# --- SETTLE ENGINE (SUPABASE) ---

async def run_settler():
    """Periodically check for finished games and settle bets."""
    while True:
        try:
            now = datetime.now(timezone.utc)
            
            # 1. Fetch Pending Bets from Supabase (commence_time < 3h ago)
            three_hours_ago = (now - timedelta(hours=3)).isoformat()
            pending = get_pending_bets_supabase(three_hours_ago)
            
            if pending:
                add_log(f"Auto-Settler: Analyzing {len(pending)} games", style="info")
                for bet in pending:
                    # 2. Get NBA Stats (Local Cache / API)
                    player_id = find_player_id_by_name(bet['player_name'])
                    if not player_id: continue
                    
                    # Run blocking call in thread
                    # Force refresh to bypass 12h cache and get latest game results
                    log = await asyncio.to_thread(get_player_gamelog, player_id, None, True)
                    if not log: continue
                    
                    # 3. Determine Outcome
                    latest_game = log[0]
                    
                    # Verify game date (ensure we aren't settling against an old game)
                    game_date_str = latest_game.get('GAME_DATE')
                    if game_date_str:
                        g_date = datetime.strptime(game_date_str, '%Y-%m-%d').date()
                        b_date = datetime.fromisoformat(bet['commence_time'].replace('Z', '+00:00')).date()
                        # If latest game is older than bet date (allow 1 day diff for TZ), skip
                        if g_date < (b_date - timedelta(days=1)):
                            continue
                    
                    stat_key = None
                    for market_key, api_key in MARKET_STAT_MAP.items():
                        if get_prop_key(market_key) == bet['prop_type']:
                            stat_key = api_key
                            break
                    
                    if not stat_key:
                        p_type_upper = bet['prop_type'].upper()
                        if p_type_upper == "POINTS": stat_key = "PTS"
                        elif p_type_upper == "REBOUNDS": stat_key = "REB"
                        elif p_type_upper == "ASSISTS": stat_key = "AST"
                        elif p_type_upper == "THREES": stat_key = "FG3M"
                        elif p_type_upper == "STEALS": stat_key = "STL"
                        elif p_type_upper == "BLOCKS": stat_key = "BLK"
                        elif p_type_upper == "TURNOVERS": stat_key = "TOV"
                    
                    if not stat_key: continue
                    
                    actual_value = latest_game.get(stat_key, 0)
                    won = False
                    if bet['bet_side'] == 'Over' and actual_value > bet['line']: won = True
                    elif bet['bet_side'] == 'Under' and actual_value < bet['line']: won = True
                    
                    result = "Won" if won else "Lost"
                    
                    # Calculate DUMB-FRIENDLY Unit Profit
                    # + (odds - 1) for win, -1.0 for loss
                    unit_profit = (bet['odds'] - 1.0) if won else -1.0
                    
                    # 4. Save to Supabase History (Capture full strategy metrics)
                    history_data = {
                        "id": bet['id'],
                        "player_name": bet['player_name'],
                        "matchup_title": bet['matchup_title'],
                        "prop_type": bet['prop_type'],
                        "line": bet['line'],
                        "bet_side": bet['bet_side'],
                        "odds": bet['odds'],
                        "actual_value": actual_value,
                        "result": result,
                        "kelly_fraction": bet.get('kelly_stake', 0.0),
                        "unit_profit": round(unit_profit, 4),
                        "model_projection": bet.get('projected_mean'),
                        "model_edge": bet.get('edge_percentage'),
                        "timestamp": now.isoformat()
                    }
                    save_history_supabase(history_data)
                    
                    add_log(f"Settled: {bet['player_name']} {result} ({actual_value})", style="success")
            
        except Exception as e:
            add_log(f"Settler Error: {str(e)}", style="error")
        await asyncio.sleep(300)

# --- CONFIG CACHE ---
_cached_config = None
_last_config_fetch = 0
_config_cache_ttl = 30  # Fetch config every 30 seconds

async def get_current_config():
    """Get cached config or fetch from DB."""
    global _cached_config, _last_config_fetch
    current_time = time.time()
    
    if _cached_config is None or (current_time - _last_config_fetch) > _config_cache_ttl:
        _cached_config = get_system_config()
        _last_config_fetch = current_time
        print(f"[Config] Loaded from DB: {_cached_config.get('app_env', 'testing')} mode")
    
    return _cached_config

# --- SCANNER LOGIC ---

async def run_scanner():
    global IS_SCANNING, NEXT_SCAN_TIME, BET_LIMIT, LAST_SCHEDULE_SYNC, CACHED_EVENTS
    while True:
        try:
            if IS_STOPPED:
                await asyncio.sleep(1)
                continue
            now = datetime.now(timezone.utc)
            is_hibernating = (now - LAST_REQUEST_TIME).total_seconds() > HIBERNATION_TIMEOUT
            if is_hibernating:
                await asyncio.sleep(5)
                continue
            if now < NEXT_SCAN_TIME:
                await asyncio.sleep(1)
                continue

            # Fetch current config
            config = await get_current_config()
            is_production = config.get('app_env') == 'production'
            max_games = config.get('max_games_per_scan', 3)
            event_sync_interval = config.get('event_sync_interval_seconds', 600)
            scan_interval_live = config.get('scan_interval_live_seconds', 60)
            scan_interval_idle = config.get('scan_interval_seconds', 300)
            min_edge = config.get('min_edge_threshold', 0.02)

            IS_SCANNING = True
            mode_label = "PRODUCTION" if is_production else "ECONOMIC (TESTING)"
            add_log(f"SCAN START: {mode_label}", style="header")
            
            # Use dynamic event sync interval
            if not CACHED_EVENTS or (now - LAST_SCHEDULE_SYNC).total_seconds() > event_sync_interval:
                CACHED_EVENTS = await get_nba_events()
                LAST_SCHEDULE_SYNC = now
                add_log("Schedule Synced", credit_cost=1, style="info")

            live_games, upcoming_soon, far_upcoming = [], [], []
            if CACHED_EVENTS:
                for event in CACHED_EVENTS:
                    commence_time = datetime.fromisoformat(event['commence_time'].replace('Z', '+00:00'))
                    diff = (commence_time - now).total_seconds()
                    if diff < 0: live_games.append(event)
                    elif diff < 7200: upcoming_soon.append(event)
                    else: far_upcoming.append(event)
                
                # Economic mode: only scan limited games
                is_startup_phase = (now - STARTUP_TIME).total_seconds() < 120
                if is_startup_phase:
                    to_scan = live_games + upcoming_soon + far_upcoming
                else:
                    to_scan = live_games + upcoming_soon
                    # In production, scan far upcoming every 15 min; in testing, rarely
                    if is_production and int(now.minute % 15) == 0:
                        to_scan += far_upcoming
                
                # Apply max games limit from config
                to_scan = to_scan[:max_games]
                
                if to_scan:
                    add_log(f"Scanning {len(to_scan)}/{max_games} matches (max)", style="info")
                    for event in to_scan:
                        asyncio.create_task(process_and_save_game_multi(event, min_edge))
                        await asyncio.sleep(1.0)

            update_performance_stats()
            # Dynamic wait times based on config and game state
            has_active_games = len(live_games) > 0 or len(upcoming_soon) > 0
            wait_s = scan_interval_live if has_active_games else scan_interval_idle
            NEXT_SCAN_TIME = datetime.now(timezone.utc) + timedelta(seconds=wait_s)
            add_log(f"SYNC SLEEP ({wait_s}s)", style="footer")
            IS_SCANNING = False
        except Exception as e:
            add_log(f"ERROR: {str(e)}", style="error")
            IS_SCANNING = False
            NEXT_SCAN_TIME = datetime.now(timezone.utc) + timedelta(seconds=30)
            await asyncio.sleep(1)

async def process_and_save_game_multi(game_event, min_edge_threshold=0.02):
    game_id, home_t, away_t = game_event['id'], game_event['home_team'], game_event['away_team']
    matchup_title = f"{away_t} @ {home_t}"
    
    game_odds = await get_nba_game_odds(game_id)
    if not game_odds: return
    bookmakers = game_odds.get('bookmakers', [])
    if not bookmakers: return
    add_log(f"Synced: {matchup_title}", credit_cost=1)
    
    all_props = {}
    for book in bookmakers:
        book_key = book['key']
        for market in book.get('markets', []):
            market_key = market['key']
            if market_key not in MARKET_STAT_MAP: continue
            for outcome in market.get('outcomes', []):
                p_name, side_label, line, price = "", "", 0.0, outcome.get('price', 0.0)
                desc, n_field = outcome.get('description'), outcome.get('name')
                if desc and ("Over" in desc or "Under" in desc):
                    p_name, parts = n_field, desc.split(' ')
                    side_label, line = parts[0], float(parts[1]) if len(parts) > 1 else outcome.get('point', 0.0)
                elif n_field and ("Over" in n_field or "Under" in n_field):
                    p_name, side_label, line = desc, n_field, outcome.get('point', 0.0)
                if not p_name or not side_label or not line or not price: continue
                prop_id = f"{p_name}:{market_key}:{line}:{side_label}"
                if prop_id not in all_props or price > all_props[prop_id]['price']:
                    all_props[prop_id] = {'price': price, 'book': book_key, 'p_name': p_name, 'side': side_label, 'line': line, 'market_key': market_key}
    
    for pid, data in all_props.items():
        stat_key = MARKET_STAT_MAP[data['market_key']]
        cached_player = get_cached_player_info(data['p_name'])
        if cached_player: player_id, official_team = cached_player
        else:
            player_id = find_player_id_by_name(data['p_name'])
            if not player_id: continue
            official_team = get_player_team_name(player_id)
            save_player_info(data['p_name'], player_id, official_team)
        
        async with nba_semaphore:
            gamelog = await asyncio.to_thread(get_player_gamelog, player_id)
        
        if not gamelog: continue
        proj, std_dev = calculate_weighted_stats(gamelog, stat_key)
        
        # Determine player side and opponent BEFORE adjustment
        n_official, n_home = official_team.lower(), home_t.lower()
        side_flag = "home" if n_official in n_home or n_home in n_official else "away"
        
        # Matchup Adjustment: Apply opponent defense factor
        opp_team = home_t if side_flag == "away" else away_t
        defense_factor = get_team_defense_factor(opp_team, stat_key)
        proj *= defense_factor
        
        win_prob = calculate_normal_probability(proj, std_dev, data['line'], data['side'])
        ev = calculate_ev(win_prob, data['price'])
        
        # DYNAMIC MINIMUM EDGE FILTER based on config
        if ev > min_edge_threshold:
            edge, kelly = ev * 100, kelly_criterion(win_prob, data['price'], bankroll_fraction=0.2)
            bet_id = f"{data['p_name']}:{data['market_key']}:{data['line']}:{data['side']}:{data['book']}".replace(" ", "_")
            
            # Generate explanation for high-value bets
            explanation = None
            if edge > 5.0:
                explanation = await generate_bet_explanation(data['p_name'], official_team, get_prop_key(data['market_key']), data['line'], data['side'], round(proj, 2), round(edge, 2), data['price'])

            bet = ValueBet(id=bet_id, matchup_id=game_id, matchup_title=matchup_title, player_name=data['p_name'], team=official_team, side=side_flag, prop_type=get_prop_key(data['market_key']), line=data['line'], bet_side=data['side'], odds=data['price'], bookmaker=data['book'], projected_mean=round(proj, 2), true_probability=round(win_prob, 4), ev_percentage=round(edge, 2), edge_percentage=round(edge, 2), kelly_stake=round(kelly, 4), recommendation="Strong Play" if edge > 10 else "Play" if edge > 5 else "Lean", commence_time=game_event['commence_time'], explanation=explanation, timestamp=datetime.now(timezone.utc).isoformat())
            
            # SAVE TO SUPABASE
            save_bet_to_supabase(bet.dict())

@app.on_event("startup")
async def startup_event():
    add_log("System Ready - Halted by Default", style="header")
    asyncio.create_task(run_scanner())
    asyncio.create_task(run_settler())

# --- API ENDPOINTS ---

@app.get("/api/system/status", response_model=SystemStatus)
async def get_system_status(user=Depends(get_current_user)):
    global NEXT_SCAN_TIME, REMAINING_SECONDS_ON_STOP, BET_LIMIT
    now = datetime.now(timezone.utc)
    is_hibernating = (now - LAST_REQUEST_TIME).total_seconds() > HIBERNATION_TIMEOUT
    next_in = int(REMAINING_SECONDS_ON_STOP) if IS_STOPPED else max(0, int((NEXT_SCAN_TIME - now).total_seconds()))
    
    bankroll = 1000.0
    if user:
        bankroll = get_user_bankroll(user.id)
    
    # Get current config for display
    config = await get_current_config()
    
    return {
        "mode": "Smart Refresh",
        "is_hibernating": is_hibernating,
        "is_stopped": IS_STOPPED,
        "is_scanning": IS_SCANNING,
        "credits_used": TOTAL_CREDITS_USED,
        "logs": SYSTEM_LOGS,
        "next_scan_in": next_in,
        "session_stats": SESSION_STATS,
        "bet_limit": BET_LIMIT,
        "bankroll": bankroll,
        "app_env": config.get('app_env', 'testing'),
        "scan_interval_seconds": config.get('scan_interval_seconds', 300),
        "max_games_per_scan": config.get('max_games_per_scan', 3)
    }

@app.get("/api/bets/history")
async def get_bet_history(user=Depends(get_current_user)):
    # Fetch recent history for display list (last 100 with all columns)
    history = get_history_supabase()

    # Lifetime total via count-only query (no data transfer)
    lifetime_total = get_history_count_supabase()

    # Compute rolling stats from the already-fetched history list
    sim_wins = 0
    sim_total = 0
    for bet in history:
        if bet.get('kelly_fraction', 0) > 0.01:
             sim_total += 1
             if bet['result'] == 'Won': sim_wins += 1

    hit_rate = (sim_wins / sim_total * 100) if sim_total > 0 else 0.0

    return {
        "history": history,
        "wins": sim_wins,
        "total": sim_total,
        "lifetime_total": lifetime_total,
        "hit_rate": round(hit_rate, 1)
    }

@app.get("/api/system/backtesting", response_model=BacktestResponse)
async def get_backtesting_stats(user=Depends(get_current_user)):
    # Get user profile
    initial_bankroll = 1000.0
    journey_start = None
    if user:
        profile = get_user_profile(user.id)
        initial_bankroll = float(profile.get('bankroll', 1000.0))
        journey_start = profile.get('journey_start')

    # ROLLING 100 SIMULATION
    # Get more rows than 100 to ensure we have enough 'high edge' bets after filtering
    rows = get_history_for_stats(since_iso=journey_start, limit=250)
    if not rows:
        rows = get_history_for_stats(limit=250)
    
    sim_wins = 0
    sim_total = 0
    current_sim_bankroll = initial_bankroll
    total_invested = 0.0
    history_points = []

    # Optimization: Process the newest history but filter for the BEST signals
    for bet in rows:
        # Use kelly_fraction as the decision trigger. 
        # A 5% edge usually corresponds to > 0.05 kelly_fraction with our current settings.
        k_frac = bet.get('kelly_fraction', 0)
        if k_frac >= 0.08: # STRONGER SIGNAL FILTER (>8% predicted edge equivalent)
            sim_total += 1
            # Simulation staking logic (compounding)
            stake = 0.02 * current_sim_bankroll # Fixed 2% unit size for safer backtesting
            total_invested += stake
            
            if bet['result'] == 'Won':
                sim_wins += 1
                profit = stake * (bet['odds'] - 1.0)
            else:
                profit = -stake
                
            current_sim_bankroll += profit
            history_points.append(BacktestPoint(date=bet['timestamp'], profit=round(current_sim_bankroll, 2)))

    if sim_total == 0:
        return {"win_rate": 0.0, "roi": 0.0, "total_profit": 0.0, "bets_tracked": 0, "history": []}
        
    total_profit = current_sim_bankroll - initial_bankroll
    win_rate = (sim_wins / sim_total) * 100
    roi = (total_profit / total_invested * 100) if total_invested > 0 else 0.0
    
    return {
        "win_rate": round(win_rate, 2),
        "roi": round(roi, 2),
        "total_profit": round(total_profit, 2),
        "bets_tracked": sim_total,
        "history": history_points
    }

@app.post("/api/user/bankroll")
async def update_bankroll(data: BankrollUpdate, user=Depends(get_current_user)):
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
        
    update_user_bankroll(user.id, data.bankroll)
    add_log(f"Bankroll updated to ${data.bankroll:,.2f}", style="success")
    return {"status": "ok", "bankroll": data.bankroll}

@app.post("/api/system/mode/{mode}")
async def set_system_mode(mode: str, user=Depends(get_current_user)):
    if not user or not is_user_admin(user.id):
        raise HTTPException(status_code=403, detail="Admin privileges required")
    if mode not in ("stop", "play", "restart"):
        raise HTTPException(status_code=400, detail="Invalid mode. Must be: stop, play, restart")
    global IS_STOPPED, NEXT_SCAN_TIME, REMAINING_SECONDS_ON_STOP, STARTUP_TIME, CACHED_EVENTS, LAST_SCHEDULE_SYNC
    now = datetime.now(timezone.utc)
    if mode == "stop":
        REMAINING_SECONDS_ON_STOP = (NEXT_SCAN_TIME - now).total_seconds()
        IS_STOPPED = True
        add_log("HALT: STOPPED", style="footer")
    elif mode == "play":
        STARTUP_TIME = now
        NEXT_SCAN_TIME = now
        IS_STOPPED = False
        add_log("PROTOCOL: START", style="header")
    elif mode == "restart":
        clear_active_bets_supabase()
        CACHED_EVENTS, LAST_SCHEDULE_SYNC, STARTUP_TIME, NEXT_SCAN_TIME, IS_STOPPED = [], now - timedelta(hours=1), now, now, False
        add_log("PROTOCOL: RESTART", style="header")
    return {"status": "ok", "mode": mode}

@app.post("/api/system/limit/{limit}")
async def set_bet_limit(limit: int, user=Depends(get_current_user)):
    if not user or not is_user_admin(user.id):
        raise HTTPException(status_code=403, detail="Admin privileges required")
    if not (10 <= limit <= 200):
        raise HTTPException(status_code=400, detail="Limit must be between 10 and 200")
    global BET_LIMIT
    BET_LIMIT = limit
    add_log(f"SCAN CAPACITY: {limit} props per cycle")
    return {"status": "ok", "limit": limit}

@app.get("/api/today/value-bets", response_model=ValueBetsResponse)
async def get_value_bets():
    bets = get_active_bets_supabase(limit=BET_LIMIT)
    is_hibernating = (datetime.now(timezone.utc) - LAST_REQUEST_TIME).total_seconds() > HIBERNATION_TIMEOUT
    return {"date": datetime.now(timezone.utc).isoformat(), "count": len(bets), "bets": bets, "is_live": not is_hibernating and not IS_STOPPED}

# --- SYSTEM CONFIG ENDPOINTS ---

@app.get("/api/system/config")
async def get_config(user=Depends(get_current_user)):
    """Get current system configuration (admin only for full details)."""
    config = get_system_config()
    
    # Mask API key unless user is admin
    is_admin = user and is_user_admin(user.id)
    if config.get("odds_api_key") and not is_admin:
        # Mask the key (show only last 4 characters)
        key = config["odds_api_key"]
        config["odds_api_key"] = f"{'*' * (len(key) - 4)}{key[-4:]}" if len(key) > 4 else "****"
    
    return config

@app.post("/api/system/config")
async def update_config(data: ConfigUpdate, user=Depends(get_current_user)):
    """Update system configuration (admin only)."""
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    
    if not is_user_admin(user.id):
        raise HTTPException(status_code=403, detail="Admin privileges required")
    
    # Filter out None values and empty strings for API key
    update_data = {k: v for k, v in data.dict().items() if v is not None}
    
    # Don't update API key if empty string (preserve existing key)
    if "odds_api_key" in update_data and update_data["odds_api_key"] == "":
        del update_data["odds_api_key"]
    
    if update_system_config(update_data, user.id):
        # Clear the config cache so the scanner picks up changes immediately
        clear_config_cache()
        
        # Log the configuration change (without exposing the API key)
        safe_updates = {k: v for k, v in update_data.items() if k != "odds_api_key"}
        if "odds_api_key" in update_data:
            safe_updates["odds_api_key"] = "***updated***"
        add_log(f"Config updated: {safe_updates}", style="success")
        return {"status": "ok", "message": "Configuration updated successfully"}
    else:
        raise HTTPException(status_code=500, detail="Failed to update configuration")

@app.post("/api/system/config/refresh-api-key")
async def refresh_api_key(user=Depends(get_current_user)):
    """Force refresh the cached API key (admin only)."""
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    
    if not is_user_admin(user.id):
        raise HTTPException(status_code=403, detail="Admin privileges required")
    
    # Import and clear the cache
    from services.odds import _api_key_cache, _api_key_cache_time
    import services.odds as odds_module
    odds_module._api_key_cache = None
    odds_module._api_key_cache_time = 0
    
    add_log("API key cache cleared - will refresh on next request", style="success")
    return {"status": "ok", "message": "API key cache refreshed"}
