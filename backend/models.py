from pydantic import BaseModel
from typing import List, Optional

class OddsPoint(BaseModel):
    price: float
    timestamp: str

class ValueBet(BaseModel):
    id: str
    matchup_id: str
    matchup_title: str
    player_name: str
    team: str
    side: str # home or away
    prop_type: str
    line: float
    bet_side: str # Over/Under (renamed from side to avoid collision)
    odds: float
    bookmaker: str
    projected_mean: float
    true_probability: float
    ev_percentage: float
    edge_percentage: float
    kelly_stake: float
    recommendation: str
    commence_time: str
    explanation: Optional[str] = None
    timestamp: str
    odds_history: Optional[List[OddsPoint]] = None

class ValueBetsResponse(BaseModel):
    date: str
    count: int
    bets: List[ValueBet]
    is_live: bool = False

class BacktestPoint(BaseModel):
    date: str
    profit: float

class BacktestResponse(BaseModel):
    win_rate: float
    roi: float
    total_profit: float
    bets_tracked: int
    history: List[BacktestPoint]
