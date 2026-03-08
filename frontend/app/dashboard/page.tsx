'use client';

import { useEffect, useState, useMemo } from 'react';
import { ValueBetTable } from '../../components/ValueBetTable';
import { SystemConsole } from '../../components/SystemConsole';
import { Vault } from '../../components/Vault';
import { fetchValueBets, ValueBet } from '../../lib/api';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../components/AuthProvider';
import { useRouter } from 'next/navigation';
import { RefreshCw, Activity, Zap, Clock, ShieldCheck, Database, LayoutGrid, Radio, Timer, Target, BarChart3, Info, Sun, Moon, Lock, Calculator, DollarSign, Percent, Wallet, BarChart, History, CheckCircle2, XCircle, Sparkles, LogOut, User, Loader2, Search, X } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';

export default function Home() {
  const queryClient = useQueryClient();
  const { user, role, loading, supabase } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('live');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [localTimer, setLocalTimer] = useState(0);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Redirect to login if not authenticated (Optional? Or allow public view?)
  // User asked "let new users create account". Usually implies protected.
  // But maybe public view is allowed? 
  // "The terminal engine ... will solely work on a admin account, if a user is not admin it wont show..."
  // This implies non-admin users CAN see the page.
  // Unauthenticated users? Maybe redirect to login.
  
  useEffect(() => {
    if (!loading && !user) {
        router.push('/login');
    }
  }, [user, loading, router]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
        // Attempt sign out
        await supabase.auth.signOut();
        // Clear local storage just in case
        localStorage.clear();
        // Redirect immediately
        router.push('/login');
    } catch (error) {
        console.error("Logout failed:", error);
        // Force redirect anyway
        router.push('/login');
    }
  };

  const { data: sysStatus } = useQuery({
      queryKey: ['systemStatus'],
      queryFn: async () => {
          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token;
          const headers = token ? { Authorization: `Bearer ${token}` } : {};
          const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
          const res = await axios.get(`${API_URL}/api/system/status`, { headers });
          return res.data;
      },
      refetchInterval: 10000,
      refetchIntervalInBackground: false,
      staleTime: 8000,
  });

  const { data: backtestingData, isLoading: isStrategyLoading, isError: isStrategyError } = useQuery({
    queryKey: ['backtesting'],
    queryFn: async () => {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        const res = await axios.get(`${API_URL}/api/system/backtesting`, { headers });
        return res.data;
    },
    enabled: activeTab === 'strategy'
  });

  const { data: historyData } = useQuery({
    queryKey: ['betHistory'],
    queryFn: async () => {
        const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        const res = await axios.get(`${API_URL}/api/bets/history`);
        return res.data;
    },
    enabled: activeTab === 'past',
    refetchInterval: 60000
  });

  const bankrollMutation = useMutation({
    mutationFn: async (newBankroll: number) => {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        await axios.post(`${API_URL}/api/user/bankroll`, { bankroll: newBankroll }, { headers });
    },
    onSuccess: () => {
        // Invalidate all relevant queries to ensure UI sync
        queryClient.invalidateQueries({ queryKey: ['systemStatus'] });
        queryClient.invalidateQueries({ queryKey: ['backtesting'] });
        queryClient.invalidateQueries({ queryKey: ['betHistory'] });
        queryClient.invalidateQueries({ queryKey: ['valueBets'] });
    }
  });

  useEffect(() => {
    if (isDarkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [isDarkMode]);

  useEffect(() => {
    if (sysStatus) setLocalTimer(sysStatus.next_scan_in);
  }, [sysStatus?.next_scan_in]);

  useEffect(() => {
    const interval = setInterval(() => setLocalTimer(prev => (prev > 0 ? prev - 1 : 0)), 1000);
    return () => clearInterval(interval);
  }, []);

  // Realtime Subscription for Instant Updates
  useEffect(() => {
    const channel = supabase
      .channel('realtime-bets')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'latest_bets' },
        () => {
          queryClient.invalidateQueries({ queryKey: ['valueBets'] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshInterval = (activeTab === 'live' || activeTab === 'set') ? 10000 : 30000;

  const { data, isLoading } = useQuery({
    queryKey: ['valueBets'],
    queryFn: () => fetchValueBets(0),
    refetchInterval: refreshInterval,
    refetchIntervalInBackground: false,
    staleTime: 8000,
  });

  const { liveBets, setAndForget } = useMemo(() => {
    const bets = data?.bets || [];
    
    // Apply search filter
    const filtered = bets.filter(bet => {
        if (!searchQuery) return true;
        const s = searchQuery.toLowerCase();
        return (
            bet.player_name.toLowerCase().includes(s) ||
            bet.matchup_title.toLowerCase().includes(s) ||
            bet.team.toLowerCase().includes(s)
        );
    });

    const sortedBets = [...filtered].sort((a, b) => new Date(a.commence_time).getTime() - new Date(b.commence_time).getTime());
    const now = new Date();
    const live: ValueBet[] = [];
    const long: ValueBet[] = [];
    sortedBets.forEach(bet => {
      const diff = new Date(bet.commence_time).getTime() - now.getTime();
      // Logic: Live if started (diff < 0), Upcoming if future (diff >= 0)
      if (diff < 0) live.push(bet);
      else long.push(bet);
    });
    return { liveBets: live, setAndForget: long };
  }, [data, searchQuery]);

  return (
    <main className="min-h-screen bg-[#F5F5F7] dark:bg-[#000000] p-3 md:p-8 font-sans antialiased text-[#1D1D1F] dark:text-[#F5F5F7] pb-32 transition-colors duration-500">
      <div className="mx-auto max-w-7xl space-y-5 md:space-y-8">
        
        {/* Header Section */}
        <header className="flex flex-col gap-4 md:gap-6 md:flex-row md:items-center md:justify-between bg-white/80 dark:bg-[#1C1C1E]/80 backdrop-blur-xl p-5 md:p-8 rounded-[24px] md:rounded-[32px] border border-white/40 dark:border-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.04)] dark:shadow-none transition-colors">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
                <h1 className="text-2xl md:text-4xl font-black tracking-tighter text-slate-900 dark:text-white italic uppercase">Props</h1>
                <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-widest transition-all duration-500 ${
                    sysStatus?.is_stopped ? 'text-red-500 bg-red-50 border-red-100 dark:bg-red-500/10 dark:border-red-500/20' :
                    sysStatus?.is_scanning ? 'text-blue-500 bg-blue-50 border-blue-100 dark:bg-blue-500/10 dark:border-blue-500/20' :
                    'text-emerald-500 bg-emerald-50 border-emerald-100 dark:bg-emerald-500/10 dark:border-emerald-500/20'
                }`}>
                    {sysStatus?.is_scanning && <Radio className="h-3 w-3 animate-pulse" />}
                    {sysStatus?.is_stopped ? 'Halted' : sysStatus?.is_scanning ? 'Syncing' : 'Ready'}
                </div>
            </div>
            <p className="text-sm font-medium text-slate-400 dark:text-slate-500">
              Quantitative edge detection with real-time market aggregation.
            </p>
          </div>
          
            <div className="flex items-center gap-3 md:gap-6">
            <div className="hidden md:flex flex-col items-end px-4 border-r border-slate-100 dark:border-slate-800">
                <span className="text-[10px] uppercase font-black text-slate-300 dark:text-slate-600 tracking-[0.3em] mb-1">Active Protocol</span>
                <Badge variant="outline" className="text-xs font-bold text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 px-3 py-1 uppercase tracking-wider">
                    {sysStatus?.mode || 'Balanced'}
                </Badge>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setIsDarkMode(!isDarkMode)} className="rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                {isDarkMode ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5 text-slate-600" />}
            </Button>
            {user && (
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleLogout}
                    disabled={isLoggingOut}
                    className="rounded-full hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-400 hover:text-red-500 transition-colors"
                >
                    {isLoggingOut ? <Loader2 className="h-5 w-5 animate-spin" /> : <LogOut className="h-5 w-5" />}
                </Button>
            )}
          </div>
        </header>

        <Tabs defaultValue="live" onValueChange={(v) => { setActiveTab(v); setIsSearchExpanded(false); setSearchQuery(''); }} className="w-full space-y-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-2">
            <div className="flex items-center gap-3 flex-1 overflow-x-auto scrollbar-hide">
                <TabsList className="bg-white/50 dark:bg-[#1C1C1E]/50 backdrop-blur p-1.5 rounded-[20px] md:rounded-[24px] border border-white/60 dark:border-white/5 shadow-sm h-12 md:h-14 w-fit shrink-0 relative overflow-hidden transition-all duration-500">
                    <TabsTrigger value="live" className="rounded-[14px] md:rounded-[18px] px-3 md:px-8 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md gap-1.5 md:gap-2 font-bold transition-all h-full text-slate-500 data-[state=active]:text-slate-900 dark:data-[state=active]:text-white text-xs md:text-sm">
                        <Zap className={`h-3.5 w-3.5 md:h-4 md:w-4 ${activeTab === 'live' ? 'text-amber-500 fill-amber-500' : 'text-slate-400'}`} />
                        <span className="hidden md:inline">Live</span>
                        <Badge variant="secondary" className="ml-0.5 md:ml-1 h-4 md:h-5 px-1 md:px-1.5 text-[9px] md:text-[10px] font-black bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">{liveBets.length}</Badge>
                    </TabsTrigger>
                    <TabsTrigger value="set" className="rounded-[14px] md:rounded-[18px] px-3 md:px-8 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md gap-1.5 md:gap-2 font-bold transition-all h-full text-slate-500 data-[state=active]:text-slate-900 dark:data-[state=active]:text-white text-xs md:text-sm">
                        <Clock className={`h-3.5 w-3.5 md:h-4 md:w-4 ${activeTab === 'set' ? 'text-blue-500 fill-blue-500' : 'text-slate-400'}`} />
                        <span className="hidden md:inline">Upcoming</span>
                        <Badge variant="secondary" className="ml-0.5 md:ml-1 h-4 md:h-5 px-1 md:px-1.5 text-[9px] md:text-[10px] font-black bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">{setAndForget.length}</Badge>
                    </TabsTrigger>
                    <TabsTrigger value="past" className="rounded-[14px] md:rounded-[18px] px-3 md:px-8 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md gap-1.5 md:gap-2 font-bold transition-all h-full text-slate-500 data-[state=active]:text-slate-900 dark:data-[state=active]:text-white text-xs md:text-sm">
                        <History className={`h-3.5 w-3.5 md:h-4 md:w-4 ${activeTab === 'past' ? 'text-purple-500' : 'text-slate-400'}`} />
                        <span className="hidden md:inline">History</span>
                    </TabsTrigger>
                    <TabsTrigger value="strategy" className="rounded-[14px] md:rounded-[18px] px-3 md:px-8 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md gap-1.5 md:gap-2 font-bold transition-all h-full text-slate-500 data-[state=active]:text-slate-900 dark:data-[state=active]:text-white text-xs md:text-sm">
                        <BarChart className={`h-3.5 w-3.5 md:h-4 md:w-4 ${activeTab === 'strategy' ? 'text-emerald-500' : 'text-slate-400'}`} />
                        <span className="hidden md:inline">My Edge</span>
                    </TabsTrigger>
                    <TabsTrigger value="vault" className="rounded-[14px] md:rounded-[18px] px-3 md:px-8 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md gap-1.5 md:gap-2 font-bold transition-all h-full text-slate-500 data-[state=active]:text-slate-900 dark:data-[state=active]:text-white text-xs md:text-sm">
                        <Wallet className={`h-3.5 w-3.5 md:h-4 md:w-4 ${activeTab === 'vault' ? 'text-blue-500' : 'text-slate-400'}`} />
                        <span className="hidden md:inline">Vault</span>
                    </TabsTrigger>

                    {(activeTab === 'live' || activeTab === 'set') && (
                        <motion.div
                            layout
                            className={`h-full flex items-center bg-transparent ml-1 pr-1`}
                        >
                            {isSearchExpanded ? (
                                <motion.div
                                    initial={{ width: 0, opacity: 0 }}
                                    animate={{ width: '180px', opacity: 1 }}
                                    exit={{ width: 0, opacity: 0 }}
                                    className="relative h-[36px] md:h-[44px] flex items-center bg-white dark:bg-slate-800 rounded-[12px] md:rounded-[16px] shadow-inner px-2.5 md:px-3 border border-blue-500/20"
                                >
                                    <Search className="h-3 w-3 md:h-3.5 md:w-3.5 text-blue-500 shrink-0" />
                                    <input
                                        autoFocus
                                        type="text"
                                        placeholder={`Search...`}
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="w-full bg-transparent border-none focus:outline-none text-xs font-bold pl-2 pr-6 text-slate-900 dark:text-white placeholder:text-slate-400"
                                    />
                                    <button
                                        onClick={() => { setIsSearchExpanded(false); setSearchQuery(''); }}
                                        className="absolute right-2 hover:bg-slate-100 dark:hover:bg-slate-700 p-1 rounded-full transition-colors"
                                    >
                                        <X className="h-3 w-3 text-slate-400" />
                                    </button>
                                </motion.div>
                            ) : (
                                <button
                                    onClick={() => setIsSearchExpanded(true)}
                                    className="h-[36px] w-[36px] md:h-[44px] md:w-[44px] rounded-[12px] md:rounded-[16px] flex items-center justify-center hover:bg-white dark:hover:bg-slate-800 text-slate-400 hover:text-blue-500 transition-all"
                                >
                                    <Search className="h-4 w-4" />
                                </button>
                            )}
                        </motion.div>
                    )}
                </TabsList>
            </div>

            <AnimatePresence mode="wait">
                <motion.div
                    key={`${activeTab}-${sysStatus?.is_scanning}-${sysStatus?.is_stopped}-${isSearchExpanded}`}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={`flex items-center gap-3 md:gap-4 bg-white dark:bg-[#1C1C1E] rounded-2xl border border-slate-100 dark:border-white/5 text-[11px] font-bold text-slate-500 shadow-sm transition-all duration-500 overflow-hidden w-fit px-4 py-2.5 md:px-6 md:py-3`}
                >
                    <div className="flex items-center gap-2 md:gap-3">
                        {isLoading ? (
                            <Loader2 className="h-3.5 w-3.5 text-blue-500 animate-spin" />
                        ) : (
                            <Timer className={`h-3.5 w-3.5 text-slate-400`} />
                        )}
                        <span className="uppercase tracking-widest whitespace-nowrap hidden md:inline">
                            {isLoading ? 'Syncing...' : (sysStatus?.is_stopped ? 'Halted' : sysStatus?.is_scanning ? 'Scanning' : `${sysStatus?.mode || 'Smart Refresh'} Sync`)}
                        </span>
                    </div>
                    <div className="h-4 w-px bg-slate-100 dark:bg-slate-800 hidden md:block" />
                    <span className="font-mono text-slate-400 w-12 text-center whitespace-nowrap">
                        {sysStatus?.is_stopped ? '0s' : `${localTimer}s`}
                    </span>
                </motion.div>
            </AnimatePresence>
          </div>

          <TabsContent value="live" className="mt-0 outline-none">
            {isLoading ? <LoadingState /> : <ValueBetTable bets={liveBets} bankroll={sysStatus?.bankroll || 1000} searchQuery={searchQuery} tabName="Live" />}
          </TabsContent>
          
          <TabsContent value="set" className="mt-0 outline-none">
            {isLoading ? <LoadingState /> : <ValueBetTable bets={setAndForget} bankroll={sysStatus?.bankroll || 1000} searchQuery={searchQuery} tabName="Upcoming" />}
          </TabsContent>

          <TabsContent value="past" className="mt-0 outline-none">
              <BetHistory data={historyData} />
          </TabsContent>

          <TabsContent value="strategy" className="mt-0 outline-none">
              <StrategyCenter backtestingData={backtestingData} isLoading={isStrategyLoading} isError={isStrategyError} />
          </TabsContent>

          <TabsContent value="vault" className="mt-0 outline-none">
              <Vault 
                bankroll={sysStatus?.bankroll || 1000} 
                onUpdateBankroll={(val) => bankrollMutation.mutate(val)} 
                historyData={historyData} 
                isUpdating={bankrollMutation.isPending}
              />
          </TabsContent>
        </Tabs>
      </div>

      {role === 'admin' && <SystemConsole />}
    </main>
  );
}

function BetHistory({ data }: { data: any }) {
    if (!data) return <LoadingState />;

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-1000">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <StatsCard label="Recent Hit Rate" value={`${data.hit_rate}%`} icon={<Target className="h-4 w-4 text-purple-500" />} subtitle={`${data.wins} Wins / Last ${data.total} Bets`} />
                <StatsCard label="Recent Net Wins" value={data.wins - (data.total - data.wins)} icon={<Activity className="h-4 w-4 text-blue-500" />} subtitle="Wins over Losses (Last 100)" />
                <StatsCard label="Settled Bets" value={data.lifetime_total} icon={<History className="h-4 w-4 text-slate-400" />} subtitle="Lifetime Tracking" />
            </div>

            <div className="grid grid-cols-1 gap-4 pb-20">
                <div className="flex items-center justify-between px-4 mb-2">
                    <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest italic">
                        Displaying last 100 bets (Stats based on full history)
                    </p>
                </div>
                {data.history.length > 0 ? data.history.map((bet: any) => (
                    <Card key={bet.id} className="rounded-[20px] md:rounded-[28px] border-slate-100 dark:border-white/5 bg-white dark:bg-[#1C1C1E] p-4 md:p-6 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3 md:gap-4 min-w-0">
                                <div className={`h-9 w-9 md:h-10 md:w-10 rounded-full flex items-center justify-center shrink-0 ${bet.result === 'Won' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'}`}>
                                    {bet.result === 'Won' ? <CheckCircle2 className="h-4 w-4 md:h-5 md:w-5" /> : <XCircle className="h-4 w-4 md:h-5 md:w-5" />}
                                </div>
                                <div className="min-w-0">
                                    <h4 className="font-black text-slate-900 dark:text-white tracking-tight text-sm md:text-base truncate">{bet.player_name}</h4>
                                    <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest truncate">{bet.matchup_title}</p>
                                </div>
                            </div>
                            <div className="sm:text-right pl-12 sm:pl-0 shrink-0">
                                <p className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest">{bet.prop_type} {bet.bet_side} {bet.line}</p>
                                <div className="flex items-center gap-2 sm:justify-end mt-1">
                                    <span className="text-[10px] md:text-xs font-mono font-bold text-slate-500">Actual: {bet.actual_value}</span>
                                    <Badge className={bet.result === 'Won' ? 'bg-emerald-500' : 'bg-red-500'}>{bet.result.toUpperCase()}</Badge>
                                </div>
                            </div>
                        </div>
                    </Card>
                )) : (
                    <div className="py-20 text-center space-y-4 grayscale opacity-40">
                         <History className="h-12 w-12 mx-auto" />
                         <p className="font-black uppercase tracking-widest text-[10px]">No settled bets available yet.</p>
                    </div>
                )}
            </div>
        </div>
    )
}

function StatsCard({ label, value, icon, subtitle }: any) {
    return (
        <Card className="rounded-[24px] md:rounded-[32px] border-slate-100 dark:border-white/5 bg-white dark:bg-[#1C1C1E] p-5 md:p-8 shadow-sm">
            <div className="flex items-center justify-between mb-3 md:mb-4">
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em]">{label}</span>
                {icon}
            </div>
            <div className="text-2xl md:text-4xl font-black text-slate-900 dark:text-white tracking-tighter italic">{value}</div>
            <p className="text-[10px] font-bold text-slate-400 uppercase mt-2 tracking-widest">{subtitle}</p>
        </Card>
    )
}

function StrategyCenter({ backtestingData, isLoading, isError }: { backtestingData: any, isLoading: boolean, isError: boolean }) {
    if (isLoading) return <LoadingState />;
    if (isError || !backtestingData) return (
        <div className="flex flex-col items-center justify-center h-80 space-y-4 rounded-[40px] border dark:border-white/5 bg-white dark:bg-slate-900 shadow-sm">
            <div className="p-4 rounded-full bg-red-50 dark:bg-red-900/20 text-red-500">
                <Activity className="h-8 w-8" />
            </div>
            <div className="text-center">
                <p className="font-black text-slate-900 dark:text-white uppercase tracking-tighter">Unable to Load Strategy Data</p>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Please try again later</p>
            </div>
            <Button variant="outline" onClick={() => window.location.reload()}>Retry Sync</Button>
        </div>
    );

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-1000">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="rounded-[24px] border-white dark:border-white/5 shadow-sm bg-white/80 dark:bg-slate-900/80 backdrop-blur">
                    <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                        <CardTitle className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em]">Rolling Win Rate</CardTitle>
                        <Target className="h-3 w-3 text-emerald-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-black text-slate-900 dark:text-white uppercase italic tracking-tighter">{backtestingData.win_rate}%</div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase mt-1">Last {backtestingData.bets_tracked} tracked bets</p>
                    </CardContent>
                </Card>

                <Card className="rounded-[24px] border-white dark:border-white/5 shadow-sm bg-white/80 dark:bg-slate-900/80 backdrop-blur">
                    <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                        <CardTitle className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em]">Total ROI</CardTitle>
                        <Zap className="h-3 w-3 text-amber-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-black text-slate-900 dark:text-white">+{backtestingData.roi}%</div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase mt-1">Mathematical Advantage</p>
                    </CardContent>
                </Card>

                <Card className="rounded-[24px] border-white dark:border-white/5 shadow-sm bg-white/80 dark:bg-slate-900/80 backdrop-blur">
                    <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                        <CardTitle className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em]">Total Profit</CardTitle>
                        <DollarSign className="h-3 w-3 text-emerald-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-black text-slate-900 dark:text-white">${backtestingData.total_profit.toLocaleString()}</div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase mt-1">Verified Performance</p>
                    </CardContent>
                </Card>

                <Card className="rounded-[24px] border-white dark:border-white/5 shadow-sm bg-white/80 dark:bg-slate-900/80 backdrop-blur">
                    <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                        <CardTitle className="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em]">Strategy Fidelity</CardTitle>
                        <ShieldCheck className="h-3 w-3 text-blue-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-black text-slate-900 dark:text-white uppercase italic">High Alpha</div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase mt-1">Market Efficiency Beat</p>
                    </CardContent>
                </Card>
            </div>

                <Card className="rounded-[28px] md:rounded-[40px] border-none shadow-2xl bg-white dark:bg-slate-900/40 p-4 md:p-8">
                    <CardHeader className="px-2 md:px-4">
                        <CardTitle className="text-xl md:text-3xl font-black tracking-tighter uppercase italic leading-none dark:text-white">Growth Curve</CardTitle>
                        <p className="text-xs md:text-sm font-medium text-slate-400 uppercase tracking-widest mt-1 md:mt-2">Simulated Balance Evolution</p>
                    </CardHeader>
                <CardContent className="h-[250px] md:h-[400px] w-full mt-4 md:mt-8">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={backtestingData.history}>
                            <defs>
                                <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.1} />
                            <XAxis dataKey="date" hide />
                            <YAxis hide domain={['dataMin - 100', 'dataMax + 100']} />
                            <RechartsTooltip 
                                contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', color: '#fff' }}
                                itemStyle={{ color: '#10b981', fontWeight: 'bold' }}
                            />
                            <Area type="monotone" dataKey="profit" stroke="#10b981" strokeWidth={4} fillOpacity={1} fill="url(#colorProfit)" />
                        </AreaChart>
                    </ResponsiveContainer>
                </CardContent>
            </Card>
        </div>
    )
}


function LoadingState() {
    return (
        <div className="flex h-80 items-center justify-center rounded-[40px] border dark:border-white/5 bg-white dark:bg-slate-900 shadow-sm transition-colors">
            <div className="flex flex-col items-center gap-6">
                <div className="relative">
                    <motion.div animate={{ rotate: 360 }} transition={{ duration: 3, repeat: Infinity, ease: "linear" }}>
                        <RefreshCw className="h-16 w-16 text-slate-100 dark:text-slate-800" strokeWidth={1} />
                    </motion.div>
                    <Database className="h-6 w-6 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-slate-900 dark:text-white animate-pulse" />
                </div>
                <div className="text-center">
                    <p className="font-black text-slate-900 dark:text-white tracking-tighter text-2xl uppercase italic">Syncing Engine</p>
                    <p className="text-[10px] text-slate-300 dark:text-slate-600 font-black uppercase tracking-[0.3em]">Accessing Command Center Backend</p>
                </div>
            </div>
        </div>
    );
}
