import os
import asyncio
from services.db import get_all_history_supabase
import pandas as pd

async def verify_winrate():
    print("🔍 Fetching historical bets from Supabase...")
    history = get_all_history_supabase()
    
    if not history:
        print("❌ No historical bets found.")
        return

    df = pd.DataFrame(history)
    
    # 1. Overall Stats
    total_bets = len(df)
    wins = len(df[df['result'] == 'Won'])
    win_rate = (wins / total_bets) * 100
    
    # Try to calculate ROI if unit_profit exists
    if 'unit_profit' in df.columns:
        total_units = df['unit_profit'].sum()
        roi = (total_units / total_bets) * 100
    else:
        # Fallback if unit_profit is missing (calculate based on odds)
        df['calc_profit'] = df.apply(lambda x: (x['odds'] - 1) if x['result'] == 'Won' else -1, axis=1)
        total_units = df['calc_profit'].sum()
        roi = (total_units / total_bets) * 100

    print("\n" + "="*40)
    print("📊 RAW HISTORICAL DATA VERIFICATION")
    print("="*40)
    print(f"Total Bets Settled: {total_bets}")
    print(f"Total Wins:         {wins}")
    print(f"Actual Win Rate:    {win_rate:.2f}%")
    print(f"Total Unit Profit:  {total_units:.2f}u")
    print(f"Overall ROI:        {roi:.2f}%")
    print("="*40)

    # 2. Segment by Edge (if model_edge or edge_percentage exists)
    edge_col = 'model_edge' if 'model_edge' in df.columns else 'edge_percentage'
    if edge_col in df.columns:
        print("\n📈 WIN RATE BY MODEL EDGE")
        print("-" * 30)
        bins = [0, 5, 10, 15, 100]
        labels = ['0-5%', '5-10%', '10-15%', '15%+']
        df['edge_tier'] = pd.cut(df[edge_col], bins=bins, labels=labels)
        
        tier_stats = df.groupby('edge_tier', observed=True).agg({
            'result': [('Total', 'count'), ('Wins', lambda x: (x == 'Won').sum())]
        })
        tier_stats.columns = ['Total', 'Wins']
        tier_stats['Win Rate'] = (tier_stats['Wins'] / tier_stats['Total']) * 100
        print(tier_stats)
    else:
        print("\nℹ️ No edge data found in history. Segmenting by Kelly Fraction instead.")
        if 'kelly_fraction' in df.columns:
            bins = [-0.1, 0.01, 0.05, 0.1, 1.0]
            labels = ['Very Low (<1%)', 'Low (1-5%)', 'Medium (5-10%)', 'High (>10%)']
            df['kelly_tier'] = pd.cut(df['kelly_fraction'], bins=bins, labels=labels)
            tier_stats = df.groupby('kelly_tier', observed=True).agg({
                'result': [('Total', 'count'), ('Wins', lambda x: (x == 'Won').sum())]
            })
            tier_stats.columns = ['Total', 'Wins']
            tier_stats['Win Rate'] = (tier_stats['Wins'] / tier_stats['Total']) * 100
            print(tier_stats)

    print("\n" + "="*40)
    print("💡 VERDICT")
    if win_rate > 53:
        print(f"The edge appears REAL. A win rate of {win_rate:.2f}% is above the typical break-even point for -110 odds (52.38%).")
    else:
        print(f"The edge is marginal or negative ({win_rate:.2f}%). Use caution.")

if __name__ == "__main__":
    asyncio.run(verify_winrate())
