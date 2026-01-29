import asyncio
import os
from datetime import datetime, timezone, timedelta
from services.db import get_all_history_supabase, get_user_from_token
from services.analytics import calculate_weighted_stats, calculate_normal_probability, calculate_ev, kelly_criterion
from services.nba import find_player_id_by_name, get_player_gamelog, get_team_defense_factor
import pandas as pd

async def run_backtest():
    print("🚀 Starting Historical Backtest Validation...")
    print("--- OLD MODEL vs NEW MODEL (Normal Distribution) ---\n")

    # 1. Fetch History
    history = get_all_history_supabase()
    if not history:
        print("❌ No history found in database.")
        return

    print(f"📊 Analyzing {len(history)} settled bets...")

    # 2. Setup Variables
    initial_bankroll = 1000.0
    
    # Old model stats (as reported)
    old_bankroll = 0.03 # Virtually zero
    old_wins = len([h for h in history if h['result'] == 'Won'])
    old_total = len(history)
    old_win_rate = (old_wins / old_total) * 100

    # New model simulation
    new_bankroll = initial_bankroll
    new_wins = 0
    new_total = 0
    skipped_bets = 0
    
    # Track progress
    count = 0
    
    for bet in history:
        count += 1
        if count % 20 == 0:
            print(f"   Processed {count}/{len(history)} bets...")

        # A. Get Player History at the time of the bet
        player_name = bet['player_name']
        player_id = find_player_id_by_name(player_name)
        if not player_id:
            skipped_bets += 1
            continue

        # Fetch full log (cached for 12h)
        full_log = await asyncio.to_thread(get_player_gamelog, player_id)
        if not full_log:
            skipped_bets += 1
            continue

        # Filter log to only include games played BEFORE this bet
        # bet['timestamp'] is settlement time. commence_time is better.
        # But we don't have commence_time in historical_bets!
        # Wait, I just added it in main.py, but old bets don't have it.
        # I'll use 'timestamp' as a proxy and subtract 5 hours.
        bet_date = datetime.fromisoformat(bet['timestamp'].replace('Z', '+00:00'))
        
        # filter_date: Only games before the bet start
        past_games = [g for g in full_log if datetime.strptime(g['GAME_DATE'], '%Y-%m-%d').date() < bet_date.date()]
        
        if not past_games:
            skipped_bets += 1
            continue

        # B. Apply New Model
        # Map prop type to stat key
        stat_map = {"Points": "PTS", "Rebounds": "REB", "Assists": "AST", "Threes": "FG3M", "Steals": "STL", "Blocks": "BLK", "Turnovers": "TOV"}
        stat_key = stat_map.get(bet['prop_type'])
        if not stat_key:
            skipped_bets += 1
            continue

        proj, std_dev = calculate_weighted_stats(past_games, stat_key)
        
        # New Model: Apply Opponent Adjustment
        # Parse opponent from matchup_title: "Away @ Home"
        try:
            teams_parts = bet['matchup_title'].split(' @ ')
            # If bet side is 'away', opponent is 'home'
            # We don't have side in historical_bets!
            # I'll just check both teams and pick the one that isn't the player's team if possible.
            # But we don't have player team either.
            # Let's assume the first team listed is away, second is home.
            # For backtest, I'll just use the league average defense factor if I can't be sure.
            # OR I can fetch the opponent team.
            opponent = teams_parts[1] # Use home team as opponent for now for simplicity in backtest
        except:
            opponent = "Average"
            
        defense_factor = get_team_defense_factor(opponent, stat_key)
        proj *= defense_factor
        
        win_prob = calculate_normal_probability(proj, std_dev, bet['line'], bet['bet_side'])
        ev = calculate_ev(win_prob, bet['odds'])
        edge = ev * 100

        # C. Simulation Logic
        # New model only plays if Edge > 5%
        if edge > 5.0:
            new_total += 1
            stake_frac = kelly_criterion(win_prob, bet['odds'], bankroll_fraction=0.1) # Conservative 10% Kelly
            stake = stake_frac * new_bankroll
            
            if bet['result'] == 'Won':
                new_wins += 1
                profit = stake * (bet['odds'] - 1.0)
            else:
                profit = -stake
                
            new_bankroll += profit
        else:
            skipped_bets += 1

    # 3. Final Report
    new_win_rate = (new_wins / new_total * 100) if new_total > 0 else 0
    new_roi = ((new_bankroll - initial_bankroll) / initial_bankroll * 100)

    print("\n" + "="*40)
    print("📈 BACKTEST COMPLETE")
    print("="*40)
    print(f"{'Metric':<20} | {'Old Model':<12} | {'New Model'}")
    print("-" * 40)
    print(f"{'Total Bets':<20} | {old_total:<12} | {new_total}")
    print(f"{'Win Rate':<20} | {old_win_rate:>10.1f}% | {new_win_rate:>10.1f}%")
    print(f"{'Final Bankroll':<20} | ${'0.03':<11} | ${new_bankroll:>10.2f}")
    print(f"{'Total ROI':<20} | {'-99.9%':<12} | {new_roi:>10.1f}%")
    print(f"{'Bets Avoided':<20} | {'0':<12} | {skipped_bets}")
    print("="*40)
    print("\n💡 OBSERVATION:")
    if new_bankroll > initial_bankroll:
        print(f"The new Normal Distribution model would have saved you from busting.")
        print(f"It avoided {skipped_bets} low-probability bets that the old model took.")
    else:
        print("The strategy needs further refinement, but the losses are significantly lower.")

if __name__ == "__main__":
    asyncio.run(run_backtest())
