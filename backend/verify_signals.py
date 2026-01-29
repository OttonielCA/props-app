import os
import asyncio
from services.db import get_all_history_supabase
import pandas as pd

async def verify_signals():
    print("🔍 Fetching all historical data for verification...")
    history = get_all_history_supabase()
    
    if not history:
        print("❌ No historical bets found.")
        return

    df = pd.DataFrame(history)
    
    # 1. Total Stats
    print(f"\n📊 LIFETIME TOTALS")
    print(f"Total Bets Settled: {len(df)}")
    print(f"Overall Win Rate:   {(len(df[df['result'] == 'Won']) / len(df) * 100):.2f}%")

    # 2. Segment by Signal Strength (Kelly Fraction as proxy for Edge)
    # 0.08 kelly corresponds roughly to 5-8% edge depending on odds
    print("\n📈 WIN RATE BY SIGNAL STRENGTH (Kelly Fraction)")
    print("-" * 50)
    
    # Define Tiers
    df['signal_strength'] = pd.cut(df['kelly_fraction'], 
                                   bins=[-1, 0.02, 0.08, 1.0], 
                                   labels=['Low (<2%)', 'Medium (2-8%)', 'High (>8%)'])
    
    signal_stats = df.groupby('signal_strength', observed=True).agg({
        'result': [('Total', 'count'), ('Wins', lambda x: (x == 'Won').sum())]
    })
    signal_stats.columns = ['Total', 'Wins']
    signal_stats['Win Rate'] = (signal_stats['Wins'] / signal_stats['Total']) * 100
    
    # Calculate Unit Profit per tier
    # (odds - 1) if Won, -1 if Lost
    df['unit_p'] = df.apply(lambda x: (x['odds'] - 1) if x['result'] == 'Won' else -1, axis=1)
    signal_stats['Net Units'] = df.groupby('signal_strength', observed=True)['unit_p'].sum()
    
    print(signal_stats)

    print("\n" + "="*50)
    print("💡 VERDICT")
    high_win_rate = signal_stats.loc['High (>8%)', 'Win Rate']
    if high_win_rate > 55:
        print(f"CONFIRMED: High-confidence bets have a real win rate of {high_win_rate:.2f}%.")
        print(f"Profit on high-confidence signals is {signal_stats.loc['High (>8%)', 'Net Units']:.2f} units.")
    else:
        print(f"The high-confidence win rate ({high_win_rate:.2f}%) is lower than expected.")
    print("="*50)

if __name__ == "__main__":
    asyncio.run(verify_signals())
