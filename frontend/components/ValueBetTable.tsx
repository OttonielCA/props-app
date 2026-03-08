'use client';

import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { ValueBet } from '@/lib/api';
import { Swords, Users, MapPin, Trophy, Timer, HelpCircle, TrendingUp, AlertCircle, Sparkles, BrainCircuit, DollarSign, Target, ChevronDown, PlayCircle, CircleStop, RefreshCw, X, Maximize2, Minimize2, Command, Sliders, Moon, ChevronUp, Clock, Search } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer, YAxis, Tooltip as RechartsTooltip } from 'recharts';

interface ValueBetTableProps {
  bets: ValueBet[];
  bankroll: number;
  searchQuery?: string;
  tabName?: string;
}

export function ValueBetTable({ bets, bankroll, searchQuery, tabName }: ValueBetTableProps) {
  const groupedByMatchup = bets.reduce((acc, bet) => {
    const mid = bet.matchup_id;
    if (!acc[mid]) acc[mid] = [];
    acc[mid].push(bet);
    return acc;
  }, {} as Record<string, ValueBet[]>);

  const matchupIds = Object.keys(groupedByMatchup);

  if (bets.length === 0) {
    return (
      <Card className="w-full bg-white/50 dark:bg-slate-900/50 backdrop-blur border-slate-100 dark:border-slate-800 rounded-[40px]">
         <CardContent className="py-20">
            <div className="text-center flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 gap-4">
                <div className="h-16 w-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center">
                    {searchQuery ? <Search className="h-8 w-8 opacity-20" /> : <Target className="h-8 w-8 opacity-20" />}
                </div>
                <div className="space-y-1">
                    <p className="font-black text-lg uppercase tracking-tighter text-slate-900 dark:text-white">
                        {searchQuery ? 'No Results Found' : 'Scanning Markets'}
                    </p>
                    <p className="font-medium text-sm max-w-xs mx-auto">
                        {searchQuery 
                            ? `No players or teams matching "${searchQuery}" found in ${tabName} bets.`
                            : 'The engine is currently looking for high-alpha opportunities. Sit tight.'}
                    </p>
                </div>
                {searchQuery && (
                    <Badge variant="outline" className="mt-2 border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-widest">
                        Try a different search
                    </Badge>
                )}
            </div>
         </CardContent>
      </Card>
    );
  }

  return (
    <TooltipProvider>
      <div className="space-y-16">
        {matchupIds.map((mid) => {
          const gameBets = groupedByMatchup[mid];
          const matchupTitle = gameBets[0].matchup_title;
          const startTime = gameBets[0].commence_time;
          
          // Use the timestamp from the first bet in the group
          const latestTimestamp = gameBets[0].timestamp;

          const teamsFromTitle = matchupTitle.split(' @ ');
          const awayTeamName = teamsFromTitle[0];
          const homeTeamName = teamsFromTitle[1];

          return (
            <div key={mid} className="space-y-6 md:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
              <div className="flex flex-col gap-4 md:gap-6 px-2 md:px-4">
                <div className="space-y-2 md:space-y-3">
                    <div className="flex flex-wrap items-center gap-2 md:gap-3">
                        <div className="flex items-center gap-2 text-[10px] font-black text-blue-500 uppercase tracking-[0.2em]">
                            <Swords className="h-3 w-3" />
                            Live Market
                        </div>
                        {latestTimestamp && (
                            <div className="flex items-center gap-1.5 px-2 py-0.5 md:px-2.5 md:py-1 bg-white dark:bg-white/5 rounded-full border border-slate-200 dark:border-white/10 shadow-sm">
                                <Clock className="h-3 w-3 text-blue-500" />
                                <span className="text-[9px] md:text-[10px] font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                    {new Date(latestTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                            </div>
                        )}
                    </div>
                    <h2 className="text-2xl md:text-4xl font-black tracking-tighter text-slate-900 dark:text-white uppercase italic">
                        {matchupTitle}
                    </h2>
                </div>
                <CountdownTimer targetDate={startTime} />
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                {['away', 'home'].map((side) => {
                  const teamName = side === 'away' ? awayTeamName : homeTeamName;
                  const teamBets = gameBets.filter(b => b.side === side);
                  const playerNames = Array.from(new Set(teamBets.map(b => b.player_name)));

                  if (teamBets.length === 0) return null;

                  return (
                    <div key={side} className="space-y-4">
                      <div className="flex items-center justify-between px-6">
                        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">{teamName}</span>
                        <Badge variant="outline" className="rounded-full border-slate-200 dark:border-slate-800 text-[9px] font-bold text-slate-400">
                            {side === 'away' ? 'Visitor' : 'Host'}
                        </Badge>
                      </div>

                      <div className="space-y-3">
                        <Accordion type="multiple" className="space-y-3">
                        {playerNames.map(playerName => {
                            const playerBets = teamBets.filter(b => b.player_name === playerName);
                            const maxEdge = Math.max(...playerBets.map(b => b.edge_percentage));
                            const hasAIExplanation = playerBets.some(b => !!b.explanation);
                            
                            return (
                                <AccordionItem key={playerName} value={playerName} className="border-none">
                                    <Card className="rounded-[28px] border-slate-100 dark:border-white/5 bg-white dark:bg-[#1C1C1E] shadow-sm overflow-hidden transition-all hover:shadow-md">
                                        <AccordionTrigger className="hover:no-underline p-4 md:p-6 group">
                                            <div className="flex items-center justify-between w-full pr-2 md:pr-4 text-left gap-2">
                                                <div className="flex items-center gap-3 md:gap-4 min-w-0">
                                                    <div className="h-9 w-9 md:h-10 md:w-10 rounded-2xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center group-data-[state=open]:bg-blue-500 group-data-[state=open]:text-white transition-colors shrink-0">
                                                        <Users className="h-4 w-4 md:h-5 md:w-5" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="flex flex-wrap items-center gap-1 md:gap-2">
                                                            <p className="text-[9px] font-black text-blue-500 uppercase tracking-widest">Active Player</p>
                                                            {hasAIExplanation && (
                                                                <Badge className="bg-purple-500/10 text-purple-500 border-purple-500/20 text-[7px] h-3.5 px-1 font-black">
                                                                    <Sparkles className="h-2 w-2 mr-0.5" /> AI
                                                                </Badge>
                                                            )}
                                                        </div>
                                                        <h3 className="text-base md:text-xl font-black text-slate-900 dark:text-white tracking-tight leading-none mt-0.5 truncate">{playerName}</h3>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 md:gap-3 shrink-0">
                                                    <Badge className="bg-emerald-500 text-white border-0 text-[9px] md:text-[10px] font-black px-2 md:px-3 py-0.5 md:py-1 rounded-full whitespace-nowrap">
                                                        +{maxEdge.toFixed(1)}%
                                                    </Badge>
                                                    <ChevronDown className="h-4 w-4 text-slate-300 group-data-[state=open]:rotate-180 transition-transform duration-300 hidden md:block" />
                                                </div>
                                            </div>
                                        </AccordionTrigger>
                                        <AccordionContent className="px-4 md:px-6 pb-4 md:pb-6 pt-0 border-t border-slate-50 dark:border-white/5">
                                            <div className="pt-4 md:pt-6 space-y-4 md:space-y-6">
                                                {playerBets.map(bet => (
                                                    <div key={bet.id} className="space-y-4 md:space-y-6">
                                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-black/20 p-4 md:p-6 rounded-[20px] md:rounded-[24px]">
                                                            <div className="space-y-1">
                                                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{bet.prop_type}</p>
                                                                <p className="text-lg md:text-xl font-black text-slate-900 dark:text-white">{bet.bet_side} {bet.line}</p>
                                                            </div>
                                                            <div className="sm:text-right space-y-1">
                                                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Market: <span className="text-blue-500">{bet.bookmaker}</span></p>
                                                                <p className="text-lg md:text-xl font-mono font-black text-slate-900 dark:text-white">{bet.odds.toFixed(2)}</p>
                                                            </div>
                                                        </div>

                                                        {bet.explanation && (
                                                            <div className="px-1 md:px-2">
                                                                <div className="flex items-center gap-2 mb-2 md:mb-3">
                                                                    <BrainCircuit className="h-4 w-4 text-emerald-500" />
                                                                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-900 dark:text-white italic">AI Insight</span>
                                                                </div>
                                                                <p className="text-xs md:text-sm font-medium text-slate-600 dark:text-slate-400 leading-relaxed italic">
                                                                    "{bet.explanation}"
                                                                </p>
                                                            </div>
                                                        )}

                                                        <div className="grid grid-cols-2 gap-3 md:gap-4">
                                                            <div className="bg-emerald-500 p-4 md:p-6 rounded-[20px] md:rounded-[24px] text-white">
                                                                <p className="text-[8px] md:text-[9px] font-black uppercase tracking-widest opacity-70 mb-1">Est. Profit</p>
                                                                <div className="flex items-center text-lg md:text-2xl font-black italic tracking-tighter">
                                                                    <DollarSign className="h-4 w-4 md:h-5 md:w-5" />
                                                                    {(bankroll * bet.kelly_stake * (bet.odds - 1)).toFixed(2)}
                                                                </div>
                                                            </div>
                                                            <div className="bg-slate-900 dark:bg-white p-4 md:p-6 rounded-[20px] md:rounded-[24px] text-white dark:text-black">
                                                                <p className="text-[8px] md:text-[9px] font-black uppercase tracking-widest opacity-70 mb-1">Rec. Bet</p>
                                                                <div className="flex items-center text-lg md:text-2xl font-black italic tracking-tighter">
                                                                    <DollarSign className="h-4 w-4 md:h-5 md:w-5" />
                                                                    {(bankroll * bet.kelly_stake).toFixed(2)}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </AccordionContent>
                                    </Card>
                                </AccordionItem>
                            )
                        })}
                        </Accordion>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </TooltipProvider>
  );
}

function CountdownTimer({ targetDate }: { targetDate: string }) {
    const [timeLeft, setTimeLeft] = useState('');
    const [isFar, setIsFar] = useState(false);

    useEffect(() => {
        const updateTimer = () => {
            const now = new Date().getTime();
            const distance = new Date(targetDate).getTime() - now;
            
            // Check if > 2 hours (7200000 ms)
            setIsFar(distance > 7200000);

            if (distance < 0) { setTimeLeft('LIVE'); return; }
            
            const h = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const m = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
            setTimeLeft(`${h}h ${m}m`);
        };
        updateTimer();
        const id = setInterval(updateTimer, 1000);
        return () => clearInterval(id);
    }, [targetDate]);

    return (
        <div className="flex items-center gap-3 md:gap-6">
            <div className="flex items-center gap-3 md:gap-4 px-4 md:px-8 py-3 md:py-4 bg-white dark:bg-[#1C1C1E] rounded-2xl md:rounded-3xl border border-slate-100 dark:border-white/5 shadow-sm">
                <Timer className={`h-3.5 w-3.5 md:h-4 md:w-4 ${timeLeft === 'LIVE' ? 'text-red-500 animate-pulse' : 'text-slate-400'}`} />
                <div className="flex flex-col">
                    <span className="text-[8px] md:text-[9px] font-black text-slate-300 uppercase tracking-widest leading-none mb-0.5 md:mb-1">Tip-off</span>
                    <span className={`text-base md:text-lg font-black tracking-tight italic ${timeLeft === 'LIVE' ? 'text-red-600' : 'text-slate-900 dark:text-white'}`}>{timeLeft}</span>
                </div>
            </div>
            {timeLeft !== 'LIVE' && (
                <Badge variant="outline" className={`h-7 md:h-8 px-2 md:px-3 rounded-lg md:rounded-xl border ${isFar ? 'border-blue-200 text-blue-500' : 'border-emerald-200 text-emerald-500'} text-[9px] md:text-[10px] font-black uppercase tracking-widest hidden sm:flex`}>
                    {isFar ? '15m Refresh' : '1m Refresh'}
                </Badge>
            )}
        </div>
    )
}

function SyncTimer({ latestTimestamp }: { latestTimestamp: string }) {
    const [elapsed, setElapsed] = useState('');

    useEffect(() => {
        const update = () => {
            const lastSync = new Date(latestTimestamp).getTime();
            const now = new Date().getTime();
            const diffSeconds = Math.max(0, Math.floor((now - lastSync) / 1000));
            
            if (diffSeconds < 5) {
                setElapsed('Just now');
            } else if (diffSeconds < 60) {
                setElapsed(`${diffSeconds}s ago`);
            } else {
                const mins = Math.floor(diffSeconds / 60);
                const secs = diffSeconds % 60;
                setElapsed(`${mins}m ${secs}s ago`);
            }
        };
        update();
        const id = setInterval(update, 1000);
        return () => clearInterval(id);
    }, [latestTimestamp]);

    return (
        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-white/5 rounded-full border border-slate-200 dark:border-white/10 shadow-sm">
            <Clock className="h-3 w-3 text-blue-500" />
            <span className="text-[10px] font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Synced {elapsed}
            </span>
        </div>
    )
}
