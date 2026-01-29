import os
import asyncio
from services.db import get_client

async def cleanup_database():
    supabase = get_client()
    if not supabase:
        print("❌ Supabase client not initialized.")
        return

    print("🔍 Starting Database Cleanup...")
    
    # We want to remove bets that were likely from the Old Model
    # Criteria: 
    # 1. model_edge is null (Old bets didn't save this)
    # 2. edge_percentage < 5% (Noise bets)
    
    try:
        # Option 1: Remove bets with null edge (Very likely old model)
        # In Supabase-py, we use 'is_.null()'
        print("🗑️ Removing bets with missing edge data (Old Model legacy)...")
        res1 = supabase.table("historical_bets").delete().is_("model_edge", "null").execute()
        count1 = len(res1.data) if res1.data else 0
        
        # Option 2: Remove low-edge noise
        print("🗑️ Removing low-edge noise bets (<5% edge)...")
        res2 = supabase.table("historical_bets").delete().lt("model_edge", 5.0).execute()
        count2 = len(res2.data) if res2.data else 0
        
        print("\n" + "="*40)
        print("✅ CLEANUP COMPLETE")
        print("="*40)
        print(f"Old Model bets removed:  {count1}")
        print(f"Low-edge noise removed: {count2}")
        print(f"Total entries purged:   {count1 + count2}")
        print("="*40)
        print("\n🚀 Your frontend stats will now reflect the High-Alpha strategy.")

    except Exception as e:
        print(f"❌ Error during cleanup: {e}")

if __name__ == "__main__":
    asyncio.run(cleanup_database())
