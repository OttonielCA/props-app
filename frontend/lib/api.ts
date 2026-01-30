import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

// Get auth token from localStorage (Supabase v2 compatible)
const getAuthToken = () => {
  if (typeof window === 'undefined') return null;
  
  try {
    // Supabase v2 stores token as JSON in keys like "sb-<project-ref>-auth-token"
    // Find the key that matches the pattern
    const supabaseKey = Object.keys(localStorage).find(key => 
      key.startsWith('sb-') && key.endsWith('-auth-token')
    );
    
    if (supabaseKey) {
      const tokenData = localStorage.getItem(supabaseKey);
      if (tokenData) {
        const parsed = JSON.parse(tokenData);
        // Return the access_token from the session object
        return parsed.access_token || null;
      }
    }
    
    // Fallback: try the old keys
    const fallbackToken = localStorage.getItem('sb-token') || localStorage.getItem('supabase.auth.token');
    if (fallbackToken) {
      // Try to parse it in case it's JSON
      try {
        const parsed = JSON.parse(fallbackToken);
        return parsed.access_token || fallbackToken;
      } catch {
        return fallbackToken;
      }
    }
  } catch (e) {
    console.error('Error getting auth token:', e);
  }
  
  return null;
};

// Axios instance with auth header
const apiClient = axios.create({
  baseURL: API_URL,
});

apiClient.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface OddsPoint {
  price: number;
  timestamp: string;
}

export interface ValueBet {
  id: string;
  matchup_id: string;
  matchup_title: string;
  player_name: string;
  team: string;
  side: string;
  prop_type: string;
  line: number;
  bet_side: string;
  odds: number;
  bookmaker: string;
  projected_mean: number;
  true_probability: number;
  ev_percentage: number;
  edge_percentage: number;
  kelly_stake: number;
  recommendation: string;
  commence_time: string;
  explanation?: string;
  timestamp: string;
  odds_history?: OddsPoint[];
}

export interface ValueBetsResponse {
  date: string;
  count: number;
  bets: ValueBet[];
  is_live: boolean;
}

export interface SystemConfig {
  app_env: string;
  odds_api_key?: string;
  scan_interval_seconds: number;
  scan_interval_live_seconds: number;
  max_games_per_scan: number;
  event_sync_interval_seconds: number;
  min_edge_threshold: number;
  high_confidence_threshold: number;
  backtest_edge_threshold: number;
  updated_at?: string;
}

export const fetchValueBets = async (minEdge = 0): Promise<ValueBetsResponse> => {
  const response = await axios.get(`${API_URL}/api/today/value-bets`, {
    params: { min_edge: minEdge }
  });
  return response.data;
};

// System Config API
export const fetchSystemConfig = async (): Promise<SystemConfig> => {
  const response = await apiClient.get('/api/system/config');
  return response.data;
};

export const updateSystemConfig = async (config: Partial<SystemConfig>): Promise<{ status: string; message: string }> => {
  const response = await apiClient.post('/api/system/config', config);
  return response.data;
};

export const refreshApiKeyCache = async (): Promise<{ status: string; message: string }> => {
  const response = await apiClient.post('/api/system/config/refresh-api-key');
  return response.data;
};
