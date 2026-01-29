import httpx
import os
from dotenv import load_dotenv
import asyncio
from services.db import get_odds_api_key

load_dotenv()

BASE_URL = "https://api.the-odds-api.com/v4/sports"

# Global cache for API key to avoid repeated DB calls
_api_key_cache = None
_api_key_cache_time = 0
_api_key_cache_ttl = 60  # Cache for 60 seconds

def get_cached_api_key():
    """Get API key with caching to reduce DB calls."""
    global _api_key_cache, _api_key_cache_time
    import time
    current_time = time.time()
    
    if _api_key_cache is None or (current_time - _api_key_cache_time) > _api_key_cache_ttl:
        _api_key_cache = get_odds_api_key()
        _api_key_cache_time = current_time
        if _api_key_cache:
            print(f"[OddsAPI] Loaded API key (expires cache in {_api_key_cache_ttl}s)")
    
    return _api_key_cache

# Singleton Client for Connection Pooling
_client = None

def get_http_client():
    global _client
    if _client is None or _client.is_closed:
        # Increased timeout to 15s for stability
        _client = httpx.AsyncClient(timeout=15.0, limits=httpx.Limits(max_keepalive_connections=20, max_connections=20))
    return _client

async def get_nba_events():
    """
    Fetches upcoming NBA games (events) to get their IDs.
    """
    api_key = get_cached_api_key()
    if not api_key:
        print("Error: ODDS_API_KEY not found.")
        return []

    sport_key = "basketball_nba"
    regions = "us"
    odds_format = "decimal"
    
    params = {
        "apiKey": api_key,
        "regions": regions,
        "markets": "h2h",
        "oddsFormat": odds_format,
        "dateFormat": "iso",
    }

    client = get_http_client()
    try:
        response = await client.get(f"{BASE_URL}/{sport_key}/odds", params=params)
        response.raise_for_status()
        return response.json()
    except Exception as e:
        print(f"Error fetching events: {e}")
        return []

async def get_nba_game_odds(game_id, markets="player_points,player_rebounds,player_assists"):
    """
    Fetches odds for a specific game event asynchronously with retry logic.
    """
    api_key = get_cached_api_key()
    if not api_key:
        print("Error: ODDS_API_KEY not found.")
        return None

    sport_key = "basketball_nba"
    regions = "us"
    odds_format = "decimal"
    
    params = {
        "apiKey": api_key,
        "regions": regions,
        "markets": markets,
        "oddsFormat": odds_format,
        "dateFormat": "iso",
    }

    client = get_http_client()
    for attempt in range(3):
        try:
            url = f"{BASE_URL}/{sport_key}/events/{game_id}/odds"
            response = await client.get(url, params=params)
            
            if response.status_code == 429:
                wait_time = (attempt + 1) * 5
                print(f"Rate limited (429). Waiting {wait_time}s...")
                await asyncio.sleep(wait_time)
                continue
            
            if response.status_code == 404:
                # Silently ignore 404s (game moved, removed, or ID changed)
                return None
                
            response.raise_for_status()
            return response.json()
        except Exception as e:
            if attempt == 2:
                print(f"Error fetching odds for game {game_id} after 3 attempts: {str(e)} (Type: {type(e).__name__})")
            await asyncio.sleep(1)
            
    return None

def get_prop_key(market_key):
    return market_key.replace("player_", "").capitalize()
