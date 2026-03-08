'use client';

import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PlayCircle, CircleStop, RefreshCw, Command, Sliders, Moon, ChevronUp, Settings, Key, Clock, Zap, Shield, Eye, EyeOff, Wrench } from 'lucide-react';
import { fetchSystemConfig, updateSystemConfig, refreshApiKeyCache, SystemConfig } from '../lib/api';
import { supabase } from '../lib/supabase';

interface SystemStatus {
  mode: string;
  is_hibernating: boolean;
  is_stopped: boolean;
  is_scanning: boolean;
  credits_used: number;
  logs: string[];
  next_scan_in: number;
  bet_limit: number;
  app_env: string;
  scan_interval_seconds: number;
  max_games_per_scan: number;
}

type TabType = 'logs' | 'config';
type AppEnv = 'production' | 'economic' | 'custom';

// Preset configurations
const PRESETS = {
  production: {
    scan_interval_seconds: 60,
    scan_interval_live_seconds: 60,
    max_games_per_scan: 10,
  },
  economic: {
    scan_interval_seconds: 300,
    scan_interval_live_seconds: 60,
    max_games_per_scan: 3,
  },
};

export function SystemConsole() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isBubble, setIsBubble] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('logs');
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(true);
  const [showApiKey, setShowApiKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  // Editable config state
  const [editableConfig, setEditableConfig] = useState<Partial<SystemConfig>>({});
  const [currentMode, setCurrentMode] = useState<AppEnv>('economic');

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  // Check if user is admin on mount
  useEffect(() => {
    const checkAdminStatus = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          setIsAdmin(false);
          setIsCheckingAdmin(false);
          return;
        }

        // Fetch user profile to check role
        const { data: profile, error } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single();

        if (error || !profile) {
          setIsAdmin(false);
        } else {
          setIsAdmin(profile.role === 'admin');
        }
      } catch (e) {
        console.error('Error checking admin status:', e);
        setIsAdmin(false);
      } finally {
        setIsCheckingAdmin(false);
      }
    };

    checkAdminStatus();
  }, []);

  const fetchStatus = async () => {
    try {
      const res = await fetch(`${API_URL}/api/system/status`);
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
      }
    } catch (e) {
      console.error("Failed to fetch system status");
    }
  };

  const fetchConfig = async () => {
    try {
      const data = await fetchSystemConfig();
      setConfig(data);
      setEditableConfig(data);
      // Set current mode based on app_env from DB, default to economic if not set
      const mode = data.app_env as AppEnv;
      setCurrentMode(['production', 'economic', 'custom'].includes(mode) ? mode : 'economic');
    } catch (e) {
      console.error("Failed to fetch config");
    }
  };

  const setMode = async (mode: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      await fetch(`${API_URL}/api/system/mode/${mode}`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      fetchStatus();
    } catch (e) {
      console.error("Failed to set mode");
    }
  };

  const updateLimit = async (val: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      await fetch(`${API_URL}/api/system/limit/${val}`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      fetchStatus();
    } catch (e) {}
  };

  const handleModeChange = (mode: AppEnv) => {
    setCurrentMode(mode);
    
    if (mode === 'production') {
      setEditableConfig({
        ...editableConfig,
        app_env: 'production',
        ...PRESETS.production,
      });
    } else if (mode === 'economic') {
      setEditableConfig({
        ...editableConfig,
        app_env: 'economic',
        ...PRESETS.economic,
      });
    } else {
      // Custom mode - just update app_env, keep current values
      setEditableConfig({
        ...editableConfig,
        app_env: 'custom',
      });
    }
  };

  const handleConfigUpdate = async () => {
    setIsSaving(true);
    setSaveMessage('');
    try {
      const result = await updateSystemConfig(editableConfig);
      setSaveMessage(result.message);
      fetchConfig();
      fetchStatus();
      setTimeout(() => setSaveMessage(''), 3000);
    } catch (e: any) {
      setSaveMessage(e.response?.data?.detail || 'Failed to update config');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRefreshApiKey = async () => {
    try {
      await refreshApiKeyCache();
      setSaveMessage('API key cache refreshed');
      setTimeout(() => setSaveMessage(''), 3000);
    } catch (e: any) {
      setSaveMessage(e.response?.data?.detail || 'Failed to refresh');
    }
  };

  useEffect(() => {
    if (isAdmin) {
      fetchStatus();
      fetchConfig();
      const interval = setInterval(() => {
        fetchStatus();
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (scrollRef.current && activeTab === 'logs') {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [status?.logs, isOpen, isExpanded, activeTab]);

  // Format seconds to human readable
  const formatInterval = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    return `${Math.floor(seconds / 3600)}h`;
  };

  // Check if controls should be disabled (preset modes)
  const controlsDisabled = currentMode !== 'custom';

  // Don't render anything while checking admin status
  if (isCheckingAdmin) {
    return null;
  }

  // Don't render anything for non-admin users
  if (!isAdmin) {
    return null;
  }

  return (
    <>
      <AnimatePresence>
        {isBubble && (
          <motion.button
            key="bubble"
            layoutId="console-surface"
            onClick={() => { setIsBubble(false); setIsOpen(true); }}
            className="fixed bottom-8 right-8 z-[100] w-16 h-16 bg-white dark:bg-[#1C1C1E] shadow-[0_12px_40px_rgba(0,0,0,0.3)] rounded-[22px] flex items-center justify-center text-slate-800 dark:text-white border border-white/40 dark:border-white/10 overflow-hidden"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
          >
              <div className="relative">
                <Command className="h-6 w-6" strokeWidth={2.5} />
                {status?.is_scanning && (
                    <motion.span 
                        animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
                        transition={{ duration: 1.5, repeat: Infinity }}
                        className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-blue-500 rounded-full border-[3px] border-white dark:border-slate-900" 
                    />
                )}
              </div>
          </motion.button>
        )}
      </AnimatePresence>

      <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-full transition-all duration-500 ${isExpanded ? 'max-w-6xl' : 'max-w-2xl'} px-3 md:px-4`}>
        <AnimatePresence>
            {isOpen && !isBubble && (
            <motion.div
                key="console-expanded"
                layoutId="console-surface"
                initial={{ opacity: 0, y: 40, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1, height: isExpanded ? '85vh' : '520px' }}
                exit={{ opacity: 0, y: 40, scale: 0.95 }}
                className="bg-white/95 dark:bg-[#1C1C1E]/95 backdrop-blur-3xl border border-slate-200 dark:border-white/10 rounded-[24px] md:rounded-[40px] shadow-[0_40px_100px_rgba(0,0,0,0.3)] overflow-hidden mb-4 flex flex-col origin-bottom"
            >
                {/* HEADER */}
                <div className="flex-none flex items-center justify-between px-4 md:px-8 py-4 md:py-5 border-b border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-white/5">
                    <div className="flex items-center gap-4">
                        <div className="flex gap-2">
                            <button onClick={() => { setIsBubble(true); setIsOpen(false); }} className="w-3.5 h-3.5 rounded-full bg-[#FF5F57]" />
                            <button onClick={() => setIsOpen(false)} className="w-3.5 h-3.5 rounded-full bg-[#FEBC2E]" />
                            <button onClick={() => setIsExpanded(!isExpanded)} className="w-3.5 h-3.5 rounded-full bg-[#28C840]" />
                        </div>
                        <span className="text-[10px] font-black text-slate-400 dark:text-white/30 uppercase tracking-[0.4em] ml-4">Terminal</span>
                    </div>
                    <div className="flex items-center gap-4">
                        <span className="text-xs font-mono font-bold text-amber-500">{status?.credits_used || 0} Credits Used</span>
                    </div>
                </div>

                {/* MODE INDICATOR */}
                <div className="flex-none px-4 md:px-8 py-2.5 md:py-3 bg-slate-100/50 dark:bg-white/[0.02] border-b border-slate-100 dark:border-white/5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2 md:gap-3 overflow-x-auto">
                            <span className={`text-[9px] md:text-[10px] font-black uppercase tracking-widest px-2.5 md:px-3 py-1 rounded-full whitespace-nowrap ${
                                currentMode === 'production' 
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' 
                                    : currentMode === 'economic'
                                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                    : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                            }`}>
                                {currentMode === 'production' ? '⚡ Production Mode' : currentMode === 'economic' ? '🐢 Economic Mode' : '⚙️ Custom Mode'}
                            </span>
                            <span className="text-[9px] md:text-[10px] text-slate-400 dark:text-white/30 whitespace-nowrap">
                                {formatInterval(editableConfig.scan_interval_seconds || 300)} • {editableConfig.max_games_per_scan || 3} games
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setActiveTab('logs')}
                                className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all ${
                                    activeTab === 'logs' 
                                        ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900' 
                                        : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-white/60 hover:bg-slate-300'
                                }`}
                            >
                                Logs
                            </button>
                            <button
                                onClick={() => setActiveTab('config')}
                                className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 ${
                                    activeTab === 'config' 
                                        ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900' 
                                        : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-white/60 hover:bg-slate-300'
                                }`}
                            >
                                <Settings className="h-3 w-3" />
                                Config
                            </button>
                        </div>
                    </div>
                </div>

                {/* CONTENT AREA */}
                {activeTab === 'logs' ? (
                    <>
                        {/* CONTROLS */}
                        <div className="flex-none p-4 md:p-8 bg-slate-50/30 dark:bg-white/[0.02] border-b border-slate-100 dark:border-white/5 space-y-4 md:space-y-8">
                            <div className="grid grid-cols-3 gap-2 md:gap-4">
                                {status?.is_stopped ? (
                                    <ControlBtn 
                                        onClick={() => setMode('play')}
                                        icon={<PlayCircle className="h-5 w-5" />}
                                        label="Start Engine"
                                        active={false}
                                        color="text-emerald-500"
                                        bg="bg-emerald-500/5 hover:bg-emerald-500/10 border-emerald-500/20"
                                    />
                                ) : (
                                    <ControlBtn 
                                        onClick={() => setMode('stop')}
                                        icon={<CircleStop className="h-5 w-5" />}
                                        label="Stop Engine"
                                        active={true}
                                        color="text-red-500"
                                        bg="bg-red-500/5 hover:bg-red-500/10 border-red-500/20"
                                    />
                                )}
                                
                                <ControlBtn 
                                    onClick={() => setMode('restart')}
                                    icon={<RefreshCw className={`h-5 w-5 ${status?.is_scanning ? 'animate-spin' : ''}`} />}
                                    label="Force Restart"
                                    active={false}
                                    color="text-blue-500"
                                    bg="bg-blue-500/5 hover:bg-blue-500/10 border-blue-500/20"
                                />

                                <div className="bg-slate-100 dark:bg-white/5 rounded-3xl p-5 flex flex-col justify-center border border-slate-200 dark:border-white/10">
                                    <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Protocol Status</span>
                                    <span className={`text-sm font-black uppercase italic ${status?.is_stopped ? 'text-red-500' : 'text-emerald-500'}`}>
                                        {status?.is_stopped ? 'Halted' : 'Active'}
                                    </span>
                                </div>
                            </div>

                            <div className="flex items-center gap-3 md:gap-6 px-4 md:px-6 py-3 md:py-4 bg-white dark:bg-black/20 rounded-2xl md:rounded-3xl border border-slate-100 dark:border-white/5 shadow-sm">
                                <div className="flex items-center gap-2 md:gap-3 text-slate-400 dark:text-white/40 uppercase font-black text-[8px] md:text-[9px] tracking-widest shrink-0">
                                    <Sliders className="h-3 w-3 md:h-3.5 md:w-3.5" />
                                    Cap
                                </div>
                                <input 
                                    type="range" min="10" max="200" step="10"
                                    value={status?.bet_limit || 50}
                                    onChange={(e) => updateLimit(e.target.value)}
                                    className="flex-1 h-1.5 bg-slate-200 dark:bg-white/10 rounded-full appearance-none cursor-pointer accent-blue-500"
                                />
                                <span className="text-xs font-mono font-bold text-slate-600 dark:text-white/60 w-16 text-right shrink-0">{status?.bet_limit} Bets</span>
                            </div>
                        </div>

                        {/* LOGS */}
                        <div ref={scrollRef} className="flex-1 overflow-y-auto p-10 font-mono text-[11px] leading-relaxed bg-white/50 dark:bg-black/20">
                            {status?.logs.filter(log => !log.includes('GET /')).map((log, i) => (
                                <div key={i} className="mb-1.5 flex gap-4">
                                    <span className="text-slate-300 dark:text-white/10 shrink-0">{(i+1).toString().padStart(3, '0')}</span>
                                    <span className={`
                                        ${log.includes('┌') || log.includes('└') ? 'text-blue-500 font-black' : ''}
                                        ${log.includes('❌') || log.includes('ERROR') ? 'text-red-500' : ''}
                                        ${log.includes('✅') ? 'text-emerald-500' : ''}
                                        ${log.includes('credits') ? 'text-amber-600 dark:text-amber-300/70' : 'text-slate-500 dark:text-white/50'}
                                    `}>
                                        {log}
                                    </span>
                                </div>
                            ))}
                            {status?.is_hibernating && !status?.is_stopped && (
                                <div className="text-amber-500 animate-pulse mt-4 flex items-center gap-2 italic text-[10px]">
                                    <Moon className="h-3 w-3" />
                                    Hibernation active... user activity required.
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    /* CONFIG PANEL */
                    <div className="flex-1 overflow-y-auto p-4 md:p-8 bg-white/50 dark:bg-black/20">
                        {saveMessage && (
                            <div className={`mb-6 p-4 rounded-2xl text-sm font-bold ${
                                saveMessage.includes('Failed') || saveMessage.includes('required')
                                    ? 'bg-red-500/10 text-red-600 border border-red-500/20'
                                    : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                            }`}>
                                {saveMessage}
                            </div>
                        )}

                        <div className="space-y-6">
                            {/* Environment Mode Selector */}
                            <div className="bg-slate-100 dark:bg-white/5 rounded-3xl p-6 border border-slate-200 dark:border-white/10">
                                <div className="flex items-center gap-3 mb-4">
                                    <div className="w-10 h-10 rounded-2xl bg-blue-500/10 flex items-center justify-center">
                                        <Zap className="h-5 w-5 text-blue-500" />
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Environment Mode</span>
                                        <p className="text-sm font-bold text-slate-800 dark:text-white">
                                            Select a preset or customize your own
                                        </p>
                                    </div>
                                </div>
                                
                                <div className="grid grid-cols-3 gap-2 md:gap-3">
                                    <button
                                        onClick={() => handleModeChange('production')}
                                        className={`px-2 md:px-4 py-2.5 md:py-3 rounded-xl text-[10px] md:text-xs font-black uppercase tracking-widest transition-all flex flex-col items-center gap-1 ${
                                            currentMode === 'production'
                                                ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/25'
                                                : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-white/60 hover:bg-slate-300'
                                        }`}
                                    >
                                        <span>⚡ Production</span>
                                        <span className="text-[8px] font-normal opacity-70">Aggressive</span>
                                    </button>
                                    <button
                                        onClick={() => handleModeChange('economic')}
                                        className={`px-2 md:px-4 py-2.5 md:py-3 rounded-xl text-[10px] md:text-xs font-black uppercase tracking-widest transition-all flex flex-col items-center gap-1 ${
                                            currentMode === 'economic'
                                                ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/25'
                                                : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-white/60 hover:bg-slate-300'
                                        }`}
                                    >
                                        <span>🐢 Economic</span>
                                        <span className="text-[8px] font-normal opacity-70">Conservative</span>
                                    </button>
                                    <button
                                        onClick={() => handleModeChange('custom')}
                                        className={`px-2 md:px-4 py-2.5 md:py-3 rounded-xl text-[10px] md:text-xs font-black uppercase tracking-widest transition-all flex flex-col items-center gap-1 ${
                                            currentMode === 'custom'
                                                ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/25'
                                                : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-white/60 hover:bg-slate-300'
                                        }`}
                                    >
                                        <span>⚙️ Custom</span>
                                        <span className="text-[8px] font-normal opacity-70">Manual Control</span>
                                    </button>
                                </div>
                                
                                {controlsDisabled && (
                                    <div className="mt-4 p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl">
                                        <p className="text-[10px] text-amber-600 dark:text-amber-400 text-center">
                                            Preset mode active. Settings below are read-only. Select "Custom" to edit.
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* API Key */}
                            <div className="bg-slate-100 dark:bg-white/5 rounded-3xl p-6 border border-slate-200 dark:border-white/10">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-2xl bg-purple-500/10 flex items-center justify-center">
                                            <Key className="h-5 w-5 text-purple-500" />
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">OddsAPI Key</span>
                                            <p className="text-sm font-bold text-slate-800 dark:text-white">
                                                {config?.odds_api_key?.includes('*') ? '••••••••' + config.odds_api_key.slice(-4) : config?.odds_api_key ? 'Set' : 'Not set'}
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => setShowApiKey(!showApiKey)}
                                        className="p-2 rounded-xl bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-white/60 hover:bg-slate-300"
                                    >
                                        {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </button>
                                </div>
                                <div className="relative">
                                    <input
                                        type={showApiKey ? 'text' : 'password'}
                                        value={editableConfig.odds_api_key || ''}
                                        onChange={(e) => setEditableConfig({ ...editableConfig, odds_api_key: e.target.value })}
                                        placeholder="Enter new API key (leave blank to keep current)..."
                                        className="w-full px-4 py-3 bg-white dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl text-sm font-mono text-slate-700 dark:text-white placeholder:text-slate-400"
                                    />
                                </div>
                                <div className="flex items-center gap-4 mt-3">
                                    <button
                                        onClick={handleRefreshApiKey}
                                        className="text-[10px] font-bold text-blue-500 hover:text-blue-600 flex items-center gap-1"
                                    >
                                        <RefreshCw className="h-3 w-3" />
                                        Refresh Cache
                                    </button>
                                </div>
                            </div>

                            {/* Scan Intervals */}
                            <div className={`bg-slate-100 dark:bg-white/5 rounded-3xl p-6 border border-slate-200 dark:border-white/10 ${controlsDisabled ? 'opacity-60' : ''}`}>
                                <div className="flex items-center gap-3 mb-4">
                                    <div className="w-10 h-10 rounded-2xl bg-orange-500/10 flex items-center justify-center">
                                        <Clock className="h-5 w-5 text-orange-500" />
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Scan Intervals</span>
                                        <p className="text-sm font-bold text-slate-800 dark:text-white">Timing Configuration</p>
                                    </div>
                                    {controlsDisabled && <Wrench className="h-4 w-4 text-slate-400 ml-auto" />}
                                </div>
                                
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 block">
                                            Idle Scan (no games)
                                        </label>
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="number"
                                                value={editableConfig.scan_interval_seconds || 300}
                                                onChange={(e) => setEditableConfig({ ...editableConfig, scan_interval_seconds: parseInt(e.target.value) })}
                                                disabled={controlsDisabled}
                                                className="flex-1 px-4 py-2 bg-white dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl text-sm font-mono disabled:opacity-50"
                                            />
                                            <span className="text-xs text-slate-500 font-bold">sec</span>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 block">
                                            Live Scan (active games)
                                        </label>
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="number"
                                                value={editableConfig.scan_interval_live_seconds || 60}
                                                onChange={(e) => setEditableConfig({ ...editableConfig, scan_interval_live_seconds: parseInt(e.target.value) })}
                                                disabled={controlsDisabled}
                                                className="flex-1 px-4 py-2 bg-white dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl text-sm font-mono disabled:opacity-50"
                                            />
                                            <span className="text-xs text-slate-500 font-bold">sec</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Max Games */}
                            <div className={`bg-slate-100 dark:bg-white/5 rounded-3xl p-6 border border-slate-200 dark:border-white/10 ${controlsDisabled ? 'opacity-60' : ''}`}>
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-2xl bg-pink-500/10 flex items-center justify-center">
                                            <Sliders className="h-5 w-5 text-pink-500" />
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Max Games Per Scan</span>
                                            <p className="text-sm font-bold text-slate-800 dark:text-white">
                                                {editableConfig.max_games_per_scan || 3} games
                                            </p>
                                        </div>
                                    </div>
                                    {controlsDisabled && <Wrench className="h-4 w-4 text-slate-400" />}
                                </div>
                                <input
                                    type="range"
                                    min="1"
                                    max="20"
                                    value={editableConfig.max_games_per_scan || 3}
                                    onChange={(e) => setEditableConfig({ ...editableConfig, max_games_per_scan: parseInt(e.target.value) })}
                                    disabled={controlsDisabled}
                                    className="w-full h-2 bg-slate-200 dark:bg-white/10 rounded-full appearance-none cursor-pointer accent-pink-500 disabled:opacity-50"
                                />
                                <div className="flex justify-between text-[9px] text-slate-400 font-bold mt-2">
                                    <span>1 (Conservative)</span>
                                    <span>20 (Aggressive)</span>
                                </div>
                            </div>

                            {/* Save Button */}
                            <button
                                onClick={handleConfigUpdate}
                                disabled={isSaving}
                                className="w-full py-4 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-2xl text-sm font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isSaving ? 'Saving...' : 'Save Configuration'}
                            </button>
                        </div>
                    </div>
                )}
            </motion.div>
            )}
        </AnimatePresence>

        <button
            onClick={() => setIsOpen(!isOpen)}
            className={`w-full bg-white dark:bg-[#1C1C1E] border border-slate-200/50 dark:border-white/10 h-14 md:h-16 rounded-full shadow-[0_12px_40px_rgba(0,0,0,0.1)] flex items-center justify-between px-5 md:px-10 transition-all hover:scale-[1.01] active:scale-[0.99] ${isBubble || (isOpen && !isBubble) ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
        >
            <div className="flex items-center gap-2 md:gap-4 min-w-0">
                <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${status?.is_stopped ? 'bg-red-500' : status?.is_scanning ? 'bg-blue-500 animate-pulse' : 'bg-emerald-500'}`} />
                <span className="text-xs md:text-sm font-black text-slate-800 dark:text-slate-200 tracking-tight uppercase italic truncate">
                    {status?.is_stopped ? 'Paused' : 'Engine Active'}
                </span>
                <span className={`text-[8px] md:text-[9px] font-black uppercase tracking-widest px-1.5 md:px-2 py-0.5 rounded-full shrink-0 ${
                    currentMode === 'production' 
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' 
                        : currentMode === 'economic'
                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                }`}>
                    {currentMode === 'production' ? 'PROD' : currentMode === 'economic' ? 'ECO' : 'CUST'}
                </span>
            </div>
            <div className="flex items-center gap-3 md:gap-6 shrink-0">
                <div className="flex flex-col items-end">
                    <span className="text-[7px] md:text-[8px] font-black uppercase tracking-[0.2em] md:tracking-[0.3em] text-slate-400">Next Pulse</span>
                    <span className="text-[10px] md:text-xs font-mono font-bold text-slate-600 dark:text-slate-400">
                        {status?.is_stopped ? '--' : `${status?.next_scan_in}s`}
                    </span>
                </div>
                <ChevronUp className="h-4 w-4 md:h-5 md:w-5 text-slate-400" />
            </div>
        </button>
      </div>
    </>
  );
}

function ControlBtn({ onClick, icon, label, active, color, bg }: any) {
    return (
        <button
            onClick={onClick}
            className={`flex flex-col items-center justify-center gap-1.5 md:gap-2 p-3 md:p-5 rounded-2xl md:rounded-3xl transition-all border ${bg} ${active ? 'scale-95 opacity-50' : 'hover:scale-[1.02]'}`}
        >
            <div className={color}>{icon}</div>
            <span className="text-[7px] md:text-[9px] font-black uppercase tracking-widest text-slate-900 dark:text-white text-center leading-tight">{label}</span>
        </button>
    )
}
