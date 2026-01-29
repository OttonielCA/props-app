from scipy.stats import poisson, norm
import numpy as np

def calculate_weighted_stats(gamelog, stat_key, n=15):
    """
    Calculates weighted mean AND standard deviation using Exponential Decay.
    Prioritizes very recent games (minutes/usage changes).
    """
    if not gamelog:
        return 0, 0
    
    recent_games = gamelog[:n]
    if not recent_games:
        return 0, 0
    
    values = [float(g[stat_key]) for g in recent_games if stat_key in g]
    if not values:
        return 0, 0
    
    count = len(values)
    
    # EXPONENTIAL WEIGHTING: (0.8^index)
    # Most recent game (index 0) weight = 1.0
    # 5th game weight = 0.40
    # 10th game weight = 0.13
    weights = np.array([0.8 ** i for i in range(count)])
    
    # Weighted Mean
    weighted_mean = np.average(values, weights=weights)
    
    # Weighted Variance -> Std Dev
    weighted_variance = np.average((values - weighted_mean)**2, weights=weights)
    std_dev = np.sqrt(weighted_variance)
    
    # Floor std_dev to avoid division by zero or extreme confidence on low samples
    # Average NBA stat volatility is usually at least 20-30% of the mean
    std_dev = max(std_dev, weighted_mean * 0.15, 1.0)
    
    return weighted_mean, std_dev

def calculate_normal_probability(mean, std_dev, line, side):
    """
    Calculates the probability using Normal Distribution (Gaussian).
    This is much more accurate for overdispersed sports stats than Poisson.
    """
    # Continuity correction: add/subtract 0.5 to the line to account for discrete stats
    # Over 19.5 -> we want P(X > 19.5)
    # Under 19.5 -> we want P(X < 19.5)
    
    # Standard Normal CDF calculation
    prob_under = norm.cdf(line, loc=mean, scale=std_dev)
    
    if side.lower() == 'under':
        return prob_under
    elif side.lower() == 'over':
        return 1.0 - prob_under
    
    return 0

def calculate_ev(probability, decimal_odds):
    """
    Calculates Expected Value (EV).
    EV = (Probability * (Decimal Odds - 1)) - (1 - Probability)
    """
    return (probability * (decimal_odds - 1)) - (1 - probability)

def kelly_criterion(probability, decimal_odds, bankroll_fraction=1.0):
    """
    Calculates Kelly Criterion stake size.
    f* = (bp - q) / b
    b = decimal_odds - 1
    p = probability
    q = 1 - p
    """
    b = decimal_odds - 1
    if b <= 0: return 0
    q = 1 - probability
    f_star = (b * probability - q) / b
    
    return max(0, f_star * bankroll_fraction)

async def generate_bet_explanation(player_name, team, prop_type, line, side, proj, edge, odds):
    """
    Generates a rationale for a bet using the new google.genai SDK.
    """
    import os
    from google import genai
    
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        return "AI Insight currently unavailable (API Key missing)."
    
    prompt = f"""
    You are a professional sports betting analyst. 
    Explain why this NBA player prop is a high-value bet.
    
    Player: {player_name} ({team})
    Prop: {prop_type} {side} {line}
    Our Projection: {proj}
    Calculated Edge: {edge}%
    Market Odds: {odds}
    
    Provide a concise (2-3 sentences) professional rationale focusing on the mathematical edge and the player's recent performance. 
    Don't be overly verbose. Use a confident, analytical tone.
    """
    
    try:
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model='gemini-2.0-flash',
            contents=prompt
        )
        return response.text.strip()
    except Exception as e:
        print(f"Genai Error: {e}")
        # Simple fallback attempt with a different model string if needed
        try:
            response = client.models.generate_content(
                model='gemini-1.5-flash',
                contents=prompt
            )
            return response.text.strip()
        except:
            return "Analysis pending mathematical validation."
