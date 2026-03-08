import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/AuthProvider';
import { Wallet, User, Settings, Shield, Zap, Target, Activity, DollarSign, Bell, Moon, Sun, Loader2, RotateCcw, Copy, Check } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { motion } from 'framer-motion';

interface VaultProps {
    bankroll: number;
    onUpdateBankroll: (val: number) => void;
    historyData: any;
    isUpdating?: boolean;
}

export function Vault({ bankroll, onUpdateBankroll, historyData, isUpdating }: VaultProps) {
    const { user, role, referralCode } = useAuth();
    const [tempBankroll, setTempBankroll] = useState<string | number>(bankroll);
    const [isEditing, setIsEditing] = useState(false);
    const [copied, setCopied] = useState(false);

    const handleCopy = () => {
        if (referralCode) {
            navigator.clipboard.writeText(referralCode);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    useEffect(() => {
        setTempBankroll(bankroll);
    }, [bankroll]);

    const handleSave = () => {
        const val = Number(tempBankroll);
        if (!isNaN(val) && val >= 0) {
            onUpdateBankroll(val);
            setIsEditing(false);
        }
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        if (val === '') {
            setTempBankroll('');
        } else {
            setTempBankroll(val);
        }
        setIsEditing(true);
    };

    return (
        <div className="max-w-6xl mx-auto space-y-5 md:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex items-center gap-3 mb-2">
                <div className="h-9 w-9 md:h-10 md:w-10 rounded-full bg-slate-900 dark:bg-white flex items-center justify-center text-white dark:text-slate-900 shrink-0">
                    <Shield className="h-4 w-4 md:h-5 md:w-5" />
                </div>
                <div>
                    <h2 className="text-xl md:text-2xl font-black uppercase tracking-tighter text-slate-900 dark:text-white italic">Command Center</h2>
                    <p className="text-[10px] md:text-xs font-bold text-slate-400 uppercase tracking-widest">User Vault & Configuration</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Bankroll Management Card */}
                <Card className="rounded-[24px] md:rounded-[32px] border-none shadow-xl bg-slate-900 text-white overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-8 opacity-[0.05] pointer-events-none">
                        <Wallet className="w-40 h-40 md:w-64 md:h-64" />
                    </div>
                    <CardHeader className="p-5 md:p-8 pb-3 md:pb-4">
                        <div className="flex items-center gap-2 mb-2">
                            <Badge variant="outline" className="text-[10px] border-purple-400 text-purple-300 px-2 py-0.5 rounded-full uppercase tracking-widest">
                                Active Capital
                            </Badge>
                        </div>
                        <CardTitle className="text-2xl md:text-3xl font-black uppercase italic tracking-tighter">Bankroll</CardTitle>
                        <CardDescription className="text-slate-400 font-medium text-xs uppercase tracking-wider">
                            Base for Kelly Criterion sizing
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-5 md:p-8 pt-3 md:pt-4">
                        <div className="flex flex-col gap-3 md:gap-4">
                            <div className="relative group">
                                <DollarSign className="absolute left-4 md:left-6 top-1/2 -translate-y-1/2 h-5 w-5 md:h-6 md:w-6 text-slate-400 group-focus-within:text-purple-400 transition-colors" />
                                <input
                                    type="number"
                                    value={tempBankroll}
                                    onChange={handleInputChange}
                                    placeholder="0.00"
                                    className="w-full bg-white/5 border-2 border-white/10 rounded-2xl pl-12 md:pl-16 pr-4 md:pr-6 py-4 md:py-6 font-mono font-black text-2xl md:text-4xl outline-none focus:border-purple-500 transition-all placeholder:text-slate-700"
                                />
                            </div>
                            <div className="flex flex-col sm:flex-row justify-end gap-2 md:gap-3">
                                <Button
                                    variant="outline"
                                    onClick={() => onUpdateBankroll(bankroll)}
                                    disabled={isUpdating}
                                    className="border-slate-700 text-slate-400 hover:bg-slate-800 rounded-xl px-4 md:px-6 py-4 md:py-6 font-black uppercase tracking-widest transition-all text-xs md:text-sm"
                                >
                                    <RotateCcw className="h-4 w-4 mr-2" />
                                    Reset
                                </Button>
                                <Button
                                    onClick={handleSave}
                                    disabled={!isEditing || tempBankroll === '' || isUpdating}
                                    className="bg-purple-600 hover:bg-purple-500 text-white rounded-xl px-6 md:px-8 py-4 md:py-6 font-black uppercase tracking-widest transition-all disabled:opacity-50 disabled:cursor-not-allowed text-xs md:text-sm"
                                >
                                    {isUpdating ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Update Balance'}
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Profile Overview Card */}
                <Card className="rounded-[32px] border-white dark:border-white/5 shadow-sm bg-white dark:bg-[#1C1C1E] p-1">
                    <div className="h-full rounded-[28px] border border-slate-100 dark:border-white/5 p-7 flex flex-col justify-between">
                        <div className="space-y-6">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500">
                                        <User className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">Profile</h3>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Identity</p>
                                    </div>
                                </div>
                                <Badge className={role === 'admin' ? 'bg-purple-500' : 'bg-slate-500'}>{role?.toUpperCase() || 'USER'}</Badge>
                            </div>
                            
                            <div className="space-y-3">
                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Email Address</p>
                                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{user?.email}</p>
                                </div>
                                
                                <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-500/5 border border-purple-100 dark:border-purple-500/10 group transition-all hover:border-purple-300">
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <p className="text-[10px] font-black text-purple-600 dark:text-purple-400 uppercase tracking-widest mb-1">Your Referral Code</p>
                                            <p className="text-lg font-mono font-black text-slate-900 dark:text-white uppercase tracking-tighter">
                                                {referralCode || 'GENERATING...'}
                                            </p>
                                        </div>
                                        <Button 
                                            size="sm" 
                                            variant="ghost" 
                                            onClick={handleCopy}
                                            className="h-8 w-8 p-0 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-500/20 text-purple-600 dark:text-purple-400"
                                        >
                                            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                        </Button>
                                    </div>
                                    <p className="text-[9px] font-bold text-purple-400 uppercase tracking-tight mt-2 italic">
                                        Invite traders to earn rewards
                                    </p>
                                </div>
                            </div>
                        </div>
                        
                        <div className="mt-6 pt-6 border-t border-slate-100 dark:border-white/5 flex gap-2">
                             <Button variant="outline" className="flex-1 rounded-xl text-xs font-bold uppercase tracking-wider" disabled>Manage Account</Button>
                        </div>
                    </div>
                </Card>

                {/* Protocol Stats - Mini Dashboard */}
                <Card className="md:col-span-2 rounded-[24px] md:rounded-[32px] border-white dark:border-white/5 shadow-sm bg-white dark:bg-[#1C1C1E] p-5 md:p-8">
                    <div className="flex items-center gap-3 mb-4 md:mb-6">
                        <Activity className="h-5 w-5 text-emerald-500" />
                        <h3 className="text-base md:text-lg font-black uppercase tracking-tighter italic text-slate-900 dark:text-white">Performance Pulse</h3>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
                        <div className="p-4 md:p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-500/5 border border-emerald-100 dark:border-emerald-500/10">
                            <div className="flex items-center gap-1.5 md:gap-2 mb-2 text-emerald-600 dark:text-emerald-400">
                                <Target className="h-3.5 w-3.5 md:h-4 md:w-4" />
                                <span className="text-[9px] md:text-[10px] font-black uppercase tracking-widest">Hit Rate</span>
                            </div>
                            <div className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tighter">{historyData?.hit_rate || 0}%</div>
                        </div>

                         <div className="p-4 md:p-6 rounded-2xl bg-blue-50 dark:bg-blue-500/5 border border-blue-100 dark:border-blue-500/10">
                            <div className="flex items-center gap-1.5 md:gap-2 mb-2 text-blue-600 dark:text-blue-400">
                                <Zap className="h-3.5 w-3.5 md:h-4 md:w-4" />
                                <span className="text-[9px] md:text-[10px] font-black uppercase tracking-widest">Wins</span>
                            </div>
                            <div className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tighter">{historyData?.wins || 0}</div>
                        </div>

                        <div className="p-4 md:p-6 rounded-2xl bg-purple-50 dark:bg-purple-500/5 border border-purple-100 dark:border-purple-500/10">
                            <div className="flex items-center gap-1.5 md:gap-2 mb-2 text-purple-600 dark:text-purple-400">
                                <Activity className="h-3.5 w-3.5 md:h-4 md:w-4" />
                                <span className="text-[9px] md:text-[10px] font-black uppercase tracking-widest">Total Bets</span>
                            </div>
                            <div className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tighter">{historyData?.total || 0}</div>
                        </div>

                         <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                            <div className="flex items-center gap-2 mb-2 text-slate-500">
                                <Settings className="h-4 w-4" />
                                <span className="text-[10px] font-black uppercase tracking-widest">Settings</span>
                            </div>
                            <div className="flex gap-2">
                                <Button size="sm" variant="ghost" className="h-8 w-8 p-0 rounded-full bg-white dark:bg-slate-700"><Bell className="h-4 w-4 text-slate-400" /></Button>
                                <Button size="sm" variant="ghost" className="h-8 w-8 p-0 rounded-full bg-white dark:bg-slate-700"><Moon className="h-4 w-4 text-slate-400" /></Button>
                            </div>
                        </div>
                    </div>
                </Card>
            </div>
        </div>
    );
}
