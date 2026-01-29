import os
from supabase import create_client, Client
from dotenv import load_dotenv
import logging

load_dotenv()

url: str = os.environ.get("SUPABASE_URL")
key: str = os.environ.get("SUPABASE_KEY")

if not url or not key:
    print("Warning: Supabase credentials missing in .env")
    supabase = None
else:
    try:
        supabase: Client = create_client(url, key)
    except Exception as e:
        print(f"Failed to initialize Supabase: {e}")
        supabase = None

def get_client():
    return supabase

def save_bet_to_supabase(bet_dict):
    if not supabase: return
    try:
        # 1. Upsert Bet
        # Ensure dict keys match schema
        data = {k: v for k, v in bet_dict.items() if k != 'odds_history'}
        supabase.table("latest_bets").upsert(data).execute()
        
        # 2. Insert Odds History
        hist = {
            "bet_id": bet_dict["id"],
            "price": bet_dict["odds"],
            "timestamp": bet_dict["timestamp"]
        }
        supabase.table("odds_history").insert(hist).execute()
    except Exception as e:
        print(f"Supabase Error (Save Bet): {e}")

def get_active_bets_supabase(limit=50):
    if not supabase: return []
    try:
        # Filter logic? 
        # For now, get all. The backend logic filters by timestamp usually.
        # But we can let DB filter.
        # "timestamp > 15 mins ago"
        # ISO string comparison works in Postgres
        from datetime import datetime, timezone, timedelta
        cutoff = (datetime.now(timezone.utc) - timedelta(minutes=15)).isoformat()
        
        response = supabase.table("latest_bets").select("*").gt("timestamp", cutoff).order("edge_percentage", desc=True).limit(limit).execute()
        
        # We need to attach odds_history?
        # Ideally yes, but for list view maybe not needed?
        # The frontend chart needs it.
        # We can fetch it separately or join.
        # supabase-py select("*, odds_history(*)")
        
        response = supabase.table("latest_bets").select("*, odds_history(price, timestamp)").gt("timestamp", cutoff).order("edge_percentage", desc=True).limit(limit).execute()
        
        # Transform odds_history to list of dicts
        bets = response.data
        for b in bets:
            # Sort history?
            if b.get('odds_history'):
                b['odds_history'].sort(key=lambda x: x['timestamp'], reverse=True)
                
        return bets
    except Exception as e:
        print(f"Supabase Error (Get Bets): {e}")
        return []

def clear_active_bets_supabase():
    if not supabase: return
    try:
        # Delete all
        supabase.table("latest_bets").delete().neq("id", "placeholder").execute()
    except Exception as e:
        print(f"Supabase Error (Clear): {e}")

def get_pending_bets_supabase(three_hours_ago):
    if not supabase: return []
    try:
        # Get bets where commence_time < 3 hours ago
        # And NOT in historical_bets? Supabase doesn't support "NOT IN" subquery easily via API.
        # But we remove settled bets from latest_bets in 'save_history_supabase'.
        # So we just need to check latest_bets where commence_time < 3h ago.
        
        response = supabase.table("latest_bets").select("*").lt("commence_time", three_hours_ago).execute()
        return response.data
    except Exception as e:
        print(f"Supabase Error (Pending): {e}")
        return []

def save_history_supabase(bet_data):
    if not supabase: return
    try:
        supabase.table("historical_bets").insert(bet_data).execute()
        
        # Remove from latest_bets?
        supabase.table("latest_bets").delete().eq("id", bet_data['id']).execute()
    except Exception as e:
        print(f"Supabase Error (Settlement): {e}")

def get_history_supabase():
    if not supabase: return []
    try:
        response = supabase.table("historical_bets").select("*").order("timestamp", desc=True).limit(100).execute()
        return response.data
    except Exception as e:
        print(f"Supabase Error (Get History): {e}")
        return []

def get_all_history_supabase():
    if not supabase: return []
    try:
        response = supabase.table("historical_bets").select("*").order("timestamp", desc=False).execute()
        return response.data
    except Exception as e:
        print(f"Supabase Error (All History): {e}")
        return []

def get_user_from_token(token: str):
    if not supabase: return None
    try:
        response = supabase.auth.get_user(token)
        return response.user
    except Exception as e:
        print(f"Auth Error: {e}")
        return None

def get_user_profile(user_id: str):
    if not supabase: return {"bankroll": 1000.0, "journey_start": None}
    try:
        response = supabase.table("profiles").select("*").eq("id", user_id).single().execute()
        return response.data if response.data else {"bankroll": 1000.0, "journey_start": None}
    except Exception as e:
        print(f"Supabase Error (Get Profile): {e}")
        return {"bankroll": 1000.0, "journey_start": None}

def get_user_bankroll(user_id: str):
    profile = get_user_profile(user_id)
    return float(profile.get('bankroll', 1000.0))

def update_user_bankroll(user_id: str, amount: float):
    if not supabase: return
    try:
        from datetime import datetime, timezone
        # Use upsert to ensure row exists
        data = {
            "id": user_id, 
            "bankroll": amount
        }
        # Only include journey_start if it doesn't cause errors
        # This is a temporary safeguard until schema is refreshed
        try:
            data["journey_start"] = datetime.now(timezone.utc).isoformat()
            supabase.table("profiles").upsert(data).execute()
        except Exception as inner_e:
            if "journey_start" in str(inner_e):
                del data["journey_start"]
                supabase.table("profiles").upsert(data).execute()
            else:
                raise inner_e
    except Exception as e:
        print(f"Supabase Error (Update Bankroll): {e}")

def get_history_for_stats(since_iso: str = None, limit: int = None):
    if not supabase: return []
    try:
        # Optimized selection for backtesting
        # For rolling stats, we might want DESC order to get the newest 100 easily
        # But simulation logic usually expects ASC order (chronological)
        # So we fetch newest first if limit is set, then reverse in memory
        is_rolling = limit is not None
        query = supabase.table("historical_bets").select("result, odds, kelly_fraction, timestamp").order("timestamp", desc=is_rolling)
        
        if since_iso:
            query = query.gt("timestamp", since_iso)
        
        if limit:
            query = query.limit(limit)
            
        response = query.execute()
        data = response.data
        
        if is_rolling:
            data.reverse() # Back to chronological for simulation
            
        return data
    except Exception as e:
        print(f"Supabase Error (Stats History): {e}")
        return []

# --- SYSTEM CONFIG FUNCTIONS ---

def get_system_config():
    """Fetch the singleton system configuration."""
    if not supabase: 
        # Return defaults if supabase not available
        return {
            "app_env": "testing",
            "odds_api_key": None,
            "scan_interval_seconds": 300,
            "scan_interval_live_seconds": 60,
            "max_games_per_scan": 3,
            "event_sync_interval_seconds": 600,
            "min_edge_threshold": 0.02,
            "high_confidence_threshold": 0.25,
            "backtest_edge_threshold": 0.08
        }
    try:
        response = supabase.table("system_config").select("*").eq("id", 1).single().execute()
        return response.data
    except Exception as e:
        print(f"Supabase Error (Get Config): {e}")
        # Return defaults on error
        return {
            "app_env": "testing",
            "odds_api_key": None,
            "scan_interval_seconds": 300,
            "scan_interval_live_seconds": 60,
            "max_games_per_scan": 3,
            "event_sync_interval_seconds": 600,
            "min_edge_threshold": 0.02,
            "high_confidence_threshold": 0.25,
            "backtest_edge_threshold": 0.08
        }

def update_system_config(config_data: dict, user_id: str = None):
    """Update the system configuration."""
    if not supabase: return False
    try:
        from datetime import datetime, timezone
        data = {
            **config_data,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }
        if user_id:
            data["updated_by"] = user_id
        
        supabase.table("system_config").upsert({"id": 1, **data}).execute()
        return True
    except Exception as e:
        print(f"Supabase Error (Update Config): {e}")
        return False

def get_odds_api_key():
    """Get the current OddsAPI key from config or environment."""
    config = get_system_config()
    # Prioritize database config, fallback to environment
    return config.get("odds_api_key") or os.environ.get("ODDS_API_KEY")

def is_user_admin(user_id: str) -> bool:
    """Check if a user has admin role."""
    if not supabase: return False
    try:
        response = supabase.table("profiles").select("role").eq("id", user_id).single().execute()
        if response.data:
            return response.data.get("role") == "admin"
        return False
    except Exception as e:
        print(f"Supabase Error (Check Admin): {e}")
        return False
