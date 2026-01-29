'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { motion } from 'framer-motion';
import { ArrowRight, BarChart3, Shield, Zap, TrendingUp, Lock, Activity, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';

export default function LandingPage() {
  const { user } = useAuth();

  const fadeIn = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.6 } }
  };

  const stagger = {
    visible: { transition: { staggerChildren: 0.1 } }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white selection:bg-emerald-500/30 font-sans relative overflow-hidden">
      <BackgroundGrid />
      
      {/* Navigation */}
      <nav className="fixed top-0 w-full z-50 border-b border-white/5 bg-black/50 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 bg-white rounded-lg flex items-center justify-center text-black">
              <Activity className="h-5 w-5" />
            </div>
            <span className="text-xl font-black italic tracking-tighter">PROPS</span>
          </div>
          
          <div className="flex items-center gap-6">
            <Link href={user ? "/dashboard" : "/login"}>
              <Button variant="outline" className="rounded-full border-white/20 bg-white/5 hover:bg-white hover:text-black transition-all font-bold text-xs uppercase tracking-widest px-6 h-9">
                {user ? "Enter Terminal" : "Member Login"}
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      <main className="pt-32 pb-20">
        
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-6 mb-32 relative">
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-[120px] -z-10" />
          <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-purple-500/10 rounded-full blur-[120px] -z-10" />

          <motion.div 
            initial="hidden"
            animate="visible"
            variants={stagger}
            className="max-w-4xl mx-auto text-center space-y-8"
          >
            <motion.div variants={fadeIn} className="flex justify-center">
              <div className="px-4 py-1.5 rounded-full border border-white/10 bg-white/5 backdrop-blur flex items-center gap-2">
                <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Live Engine Active</span>
              </div>
            </motion.div>
            
            <motion.h1 variants={fadeIn} className="text-5xl md:text-7xl lg:text-8xl font-black tracking-tighter leading-[0.9]">
              The Edge Is <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-white to-purple-400 italic">Mathematical.</span>
            </motion.h1>
            
            <motion.p variants={fadeIn} className="text-lg md:text-xl text-slate-400 max-w-2xl mx-auto font-medium leading-relaxed">
              Stop gambling. Start trading. We use normal distribution probability models and volatility adjustments to identify +EV discrepancies in the player prop market.
            </motion.p>

            <motion.div variants={fadeIn} className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
              <Link href={user ? "/dashboard" : "/login"}>
                <Button className="h-14 px-8 rounded-full bg-white text-black hover:bg-slate-200 text-sm font-black uppercase tracking-widest transition-all w-full sm:w-auto">
                  {user ? "Enter Terminal" : "Request Access"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              {!user && (
                 <Link href="/login">
                  <Button variant="ghost" className="h-14 px-8 rounded-full text-slate-400 hover:text-white hover:bg-white/5 text-sm font-bold uppercase tracking-widest transition-all w-full sm:w-auto">
                    Have an invite?
                  </Button>
                </Link>
              )}
            </motion.div>
          </motion.div>

          {/* Abstract Interface Visualization */}
          <motion.div 
            initial={{ opacity: 0, y: 100, rotateX: 20 }}
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            transition={{ duration: 1, delay: 0.4 }}
            className="mt-20 relative mx-auto max-w-5xl perspective-1000"
          >
            <MockTerminal />
          </motion.div>
        </section>

        {/* Features Grid */}
        <section className="max-w-7xl mx-auto px-6 py-20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <FeatureCard 
              icon={<TrendingUp className="h-6 w-6 text-emerald-400" />}
              title="Quant Engine"
              description="Our proprietary model calculates standard deviation and recency-weighted averages to find true probabilities."
            />
            <FeatureCard 
              icon={<Zap className="h-6 w-6 text-amber-400" />}
              title="Live Scanning"
              description="Real-time ingestion of odds from major books. We flag discrepancies instantly so you can execute before the line moves."
            />
            <FeatureCard 
              icon={<Shield className="h-6 w-6 text-purple-400" />}
              title="Bankroll Sim"
              description="Protect your capital. Integrated Kelly Criterion calculators ensure you never over-leverage on a single play."
            />
          </div>
        </section>

        {/* Social Proof / Stats */}
        <section className="border-y border-white/5 bg-white/[0.02]">
          <div className="max-w-7xl mx-auto px-6 py-20">
             <div className="grid grid-cols-2 md:grid-cols-4 gap-12 text-center">
                <StatItem value="25%+" label="High Confidence Edge" />
                <StatItem value="< 50ms" label="Latency" />
                <StatItem value="Invite" label="Access Only" />
                <StatItem value="100%" label="Transparent History" />
             </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="py-32 text-center px-6">
          <div className="max-w-2xl mx-auto space-y-8">
            <h2 className="text-4xl font-black tracking-tighter">Ready to join the 1%?</h2>
            <p className="text-slate-400 font-medium">Access is currently limited to ensure market stability for our members.</p>
             <Link href={user ? "/dashboard" : "/login"}>
                <Button className="h-14 px-12 rounded-full bg-white text-black hover:bg-slate-200 text-sm font-black uppercase tracking-widest transition-all">
                  {user ? "Enter Terminal" : "Request Invite"}
                </Button>
            </Link>
          </div>
        </section>

      </main>

      <footer className="border-t border-white/5 bg-black py-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-6">
           <div className="flex items-center gap-2 text-slate-500">
            <Activity className="h-4 w-4" />
            <span className="text-xs font-bold uppercase tracking-widest">Props Terminal V2</span>
           </div>
           <p className="text-[10px] text-slate-600 font-medium uppercase tracking-widest">
             © 2024. All calculations are probabilistic estimates.
           </p>
        </div>
      </footer>

    </div>
  );
}

function FeatureCard({ icon, title, description }: { icon: any, title: string, description: string }) {
  return (
    <div className="p-8 rounded-[32px] bg-white/5 border border-white/5 hover:bg-white/10 transition-colors group">
      <div className="h-12 w-12 rounded-2xl bg-black border border-white/10 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
        {icon}
      </div>
      <h3 className="text-xl font-bold mb-3">{title}</h3>
      <p className="text-sm text-slate-400 leading-relaxed font-medium">
        {description}
      </p>
    </div>
  )
}

function StatItem({ value, label }: { value: string, label: string }) {
  return (
    <div className="space-y-2">
      <div className="text-4xl md:text-5xl font-black tracking-tighter italic">{value}</div>
      <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">{label}</div>
    </div>
  )
}

function MockTerminal() {
  return (
    <div className="relative rounded-[32px] border border-white/10 bg-[#0A0A0A] shadow-2xl overflow-hidden group hover:border-emerald-500/20 transition-all duration-500">
        <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent pointer-events-none" />
        
        {/* Terminal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 bg-white/[0.02]">
            <div className="flex items-center gap-2">
                <div className="h-3 w-3 rounded-full bg-red-500/20 border border-red-500/50" />
                <div className="h-3 w-3 rounded-full bg-amber-500/20 border border-amber-500/50" />
                <div className="h-3 w-3 rounded-full bg-emerald-500/20 border border-emerald-500/50" />
            </div>
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[10px] font-mono font-bold text-emerald-500 uppercase tracking-wider">Live Preview</span>
            </div>
        </div>

        {/* Mock Data Table */}
        <div className="p-6 relative">
            {/* Table Header */}
            <div className="grid grid-cols-5 gap-4 mb-4 px-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                <div className="col-span-2">Player / Market</div>
                <div className="text-right">Line</div>
                <div className="text-right">Edge</div>
                <div className="text-right">Odds</div>
            </div>

            {/* Rows */}
            <div className="space-y-3">
                <MockRow 
                    name="LeBron James" 
                    prop="Over 25.5 PTS" 
                    line="25.5" 
                    edge="+12.4%" 
                    odds="-110" 
                    team="LAL vs GSW"
                />
                <MockRow 
                    name="Luka Doncic" 
                    prop="Over 8.5 REB" 
                    line="8.5" 
                    edge="+8.1%" 
                    odds="+105" 
                    team="DAL vs PHX"
                />
                <MockRow 
                    name="J. Tatum" 
                    prop="Over 4.5 AST" 
                    line="4.5" 
                    edge="+5.2%" 
                    odds="-120" 
                    team="BOS vs MIA"
                />
                 <MockRow 
                    name="S. Curry" 
                    prop="Over 4.5 3PM" 
                    line="4.5" 
                    edge="+4.8%" 
                    odds="-115" 
                    team="GSW vs LAL"
                />
            </div>
        </div>
    </div>
  )
}

function MockRow({ name, prop, line, edge, odds, team }: any) {
    return (
        <div className="grid grid-cols-5 gap-4 items-center p-4 rounded-xl bg-white/[0.03] border border-white/5">
            <div className="col-span-2">
                <div className="font-bold text-sm text-slate-200">{name}</div>
                <div className="text-[10px] text-slate-500 font-medium uppercase tracking-wide">{team} • {prop}</div>
            </div>
            <div className="text-right font-mono text-sm text-slate-400">{line}</div>
            <div className="text-right">
                <span className="text-xs font-bold text-emerald-400 bg-emerald-400/10 px-2 py-1 rounded-md border border-emerald-400/20">
                    {edge}
                </span>
            </div>
            <div className="text-right font-mono text-xs text-slate-400">{odds}</div>
        </div>
    )
}

function BackgroundGrid() {
    return (
        <div className="absolute inset-0 overflow-hidden pointer-events-none -z-20">
            <style dangerouslySetInnerHTML={{__html: `
                @keyframes grid-move {
                    0% { background-position: 0 0; }
                    100% { background-position: 0 40px; }
                }
            `}} />
            <div 
                className="absolute inset-0 opacity-[0.1]"
                style={{
                    backgroundImage: `linear-gradient(to right, #444 1px, transparent 1px), linear-gradient(to bottom, #444 1px, transparent 1px)`,
                    backgroundSize: '40px 40px',
                    animation: 'grid-move 3s linear infinite'
                }}
            />
            {/* Fade out edges */}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,transparent_0%,#050505_100%)]" />
        </div>
    )
}
