from nba_api.stats.endpoints import PlayerGameLog, CommonAllPlayers, CommonPlayerInfo, LeagueDashTeamStats
from nba_api.stats.static import players, teams
import pandas as pd
from datetime import datetime, timedelta
from functools import lru_cache
import time
import sqlite3
import json
import os
import random

# Database for persistent caching
DB_PATH = "nba_stats_cache.db"

# Configure NBA API Headers to avoid timeouts/blocks
HEADERS = {
    'Host': 'stats.nba.com',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:72.0) Gecko/20100101 Firefox/72.0',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.5',
    'Accept-Encoding': 'gzip, deflate, br',
    'x-nba-stats-origin': 'stats',
    'x-nba-stats-token': 'true',
    'Connection': 'keep-alive',
    'Referer': 'https://stats.nba.com/',
    'Pragma': 'no-cache',
    'Cache-Control': 'no-cache',
}

def init_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS player_logs (
            player_id INTEGER,
            season TEXT,
            data TEXT,
            timestamp DATETIME,
            PRIMARY KEY (player_id, season)
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS player_directory (
            name TEXT PRIMARY KEY,
            player_id INTEGER,
            team_name TEXT,
            timestamp DATETIME
        )
    ''')
    cursor.execute("PRAGMA table_info(historical_bets)")
    cols = [row[1] for row in cursor.fetchall()]
    if cols and ("kelly_fraction" not in cols):
        cursor.execute("DROP TABLE historical_bets")

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS historical_bets (
            id TEXT PRIMARY KEY,
            player_name TEXT,
            matchup_title TEXT,
            prop_type TEXT,
            line REAL,
            bet_side TEXT,
            odds REAL,
            actual_value REAL,
            result TEXT, -- Won, Lost, Pending
            kelly_fraction REAL,
            timestamp DATETIME
        )
    ''')

    cursor.execute("PRAGMA table_info(latest_bets)")
    cols = [row[1] for row in cursor.fetchall()]
    if cols and ("explanation" not in cols):
        cursor.execute("DROP TABLE latest_bets")
        cursor.execute("DROP TABLE IF EXISTS odds_history")
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS latest_bets (
            id TEXT PRIMARY KEY,
            matchup_id TEXT,
            matchup_title TEXT,
            player_name TEXT,
            team TEXT,
            side TEXT,
            prop_type TEXT,
            line REAL,
            bet_side TEXT,
            odds REAL,
            bookmaker TEXT,
            projected_mean REAL,
            true_probability REAL,
            ev_percentage REAL,
            edge_percentage REAL,
            kelly_stake REAL,
            recommendation TEXT,
            commence_time TEXT,
            explanation TEXT,
            timestamp DATETIME
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS odds_history (
            bet_id TEXT,
            price REAL,
            timestamp DATETIME
        )
    ''')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_odds_history_bet_id ON odds_history (bet_id)')
    
    conn.commit()
    conn.close()

init_db()

def get_cached_log(player_id, season, max_age_hours=12):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("SELECT data, timestamp FROM player_logs WHERE player_id = ? AND season = ?", (player_id, season))
    row = cursor.fetchone()
    conn.close()
    if row:
        data_str, ts_str = row
        ts = datetime.fromisoformat(ts_str)
        if datetime.now() - ts < timedelta(hours=max_age_hours):
            return json.loads(data_str)
    return None

def save_to_cache(player_id, season, data):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        INSERT OR REPLACE INTO player_logs (player_id, season, data, timestamp)
        VALUES (?, ?, ?, ?)
    ''', (player_id, season, json.dumps(data), datetime.now().isoformat()))
    conn.commit()
    conn.close()

def get_current_season():
    now = datetime.now()
    if now.month >= 10: start_year = now.year
    else: start_year = now.year - 1
    end_year = str(start_year + 1)[-2:]
    return f"{start_year}-{end_year}"

def get_cached_player_info(name: str):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("SELECT player_id, team_name FROM player_directory WHERE name = ?", (name,))
    row = cursor.fetchone()
    conn.close()
    return row

def save_player_info(name: str, player_id: int, team_name: str):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        INSERT OR REPLACE INTO player_directory (name, player_id, team_name, timestamp)
        VALUES (?, ?, ?, ?)
    ''', (name, player_id, team_name, datetime.now().isoformat()))
    conn.commit()
    conn.close()

def find_player_id_by_name(name: str):
    """Finds player ID by name."""
    all_players = players.get_players()
    name_lower = name.lower()
    for p in all_players:
        if p['full_name'].lower() == name_lower: return p['id']
    return None

@lru_cache(maxsize=500)
def get_player_team_name(player_id: int):
    """Fetches player's current team name."""
    try:
        # Serial politeness only if not cached
        info = CommonPlayerInfo(player_id=player_id, headers=HEADERS, timeout=30).get_dict()['resultSets'][0]['rowSet'][0]
        return info[20] # TEAM_NAME
    except:
        return "Unknown"

_league_defense_cache = None
_league_defense_cache_time = 0
_league_defense_cache_ttl = 3600  # 1 hour

def get_league_defensive_stats():
    """Fetches defensive ratings for all teams (cached with 1-hour TTL)."""
    global _league_defense_cache, _league_defense_cache_time
    current_time = time.time()

    if _league_defense_cache is not None and (current_time - _league_defense_cache_time) < _league_defense_cache_ttl:
        return _league_defense_cache

    try:
        stats = LeagueDashTeamStats(measure_type_detailed_defense='Defense', per_mode_detailed='PerGame', headers=HEADERS, timeout=30).get_data_frames()[0]
        _league_defense_cache = stats
        _league_defense_cache_time = current_time
        return stats
    except Exception as e:
        print(f"Error fetching league stats: {e}")
        return _league_defense_cache  # Return stale cache on error

def get_team_defense_factor(team_name: str, stat_key: str):
    """
    Returns a multiplier based on the opponent's defensive rank.
    1.0 = average
    < 1.0 = tough defense (lower your projection)
    > 1.0 = weak defense (increase your projection)
    """
    df = get_league_defensive_stats()
    if df is None: return 1.0
    
    # Map stat_key to Opponent column names in Dash
    # Note: Dash columns are usually like 'OPP_PTS', 'OPP_REB', 'OPP_AST'
    col_map = {"PTS": "OPP_PTS", "REB": "OPP_REB", "AST": "OPP_AST"}
    opp_col = col_map.get(stat_key)
    if not opp_col or opp_col not in df.columns: return 1.0
    
    try:
        league_avg = df[opp_col].mean()
        # Find team row. Team stats usually have 'TEAM_NAME'
        team_row = df[df['TEAM_NAME'].str.contains(team_name, case=False)]
        if team_row.empty: return 1.0
        
        team_val = team_row[opp_col].values[0]
        
        # Factor: If team allows 110 and avg is 100, factor = 1.1 (Easy)
        # If team allows 90 and avg is 100, factor = 0.9 (Hard)
        factor = team_val / league_avg
        
        # Dampen the factor (limit to +/- 15%)
        return max(0.85, min(1.15, factor))
    except:
        return 1.0

def get_player_gamelog(player_id: int, season: str = None, force_refresh: bool = False):
    if not season: season = get_current_season()
    
    if not force_refresh:
        cached = get_cached_log(player_id, season)
        if cached: return cached
        
    # Rate limit: Wait before making external API call
    time.sleep(random.uniform(1.2, 2.5))
    
    # Retry logic for NBA API
    max_retries = 3
    for attempt in range(max_retries):
        try:
            # Rapid fetch for live updates with explicit timeout
            gamelog_df = PlayerGameLog(
                player_id=player_id, 
                season=season,
                headers=HEADERS,
                timeout=30
            ).get_data_frames()[0]
            
            gamelog_df['GAME_DATE'] = pd.to_datetime(gamelog_df['GAME_DATE']).dt.strftime('%Y-%m-%d')
            data = gamelog_df.to_dict(orient='records')
            save_to_cache(player_id, season, data)
            return data
        except Exception:
            if attempt < max_retries - 1:
                time.sleep(2 * (attempt + 1))
                continue
            return []
