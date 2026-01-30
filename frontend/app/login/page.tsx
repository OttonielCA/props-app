'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../components/AuthProvider';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Shield, Loader2, AlertCircle, ArrowRight } from 'lucide-react';
import { Alert, AlertDescription } from '../../components/ui/alert';

export default function Login() {
  const router = useRouter();
  const { user } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      router.push('/dashboard');
    }
  }, [user, router]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      } else {
        // Invite-Only Logic: Validate Referral Code
        if (!referralCode) {
          throw new Error('A referral code is required to join the vault.');
        }

        const { data: isValid, error: rpcError } = await supabase.rpc('is_referral_code_valid', {
          code: referralCode.toUpperCase(),
        });

        if (rpcError) throw rpcError;
        if (!isValid) {
          throw new Error('Invalid referral code. Access denied.');
        }

        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              referral_code: referralCode.toUpperCase(),
            },
          },
        });
        if (signUpError) throw signUpError;
        
        alert('Check your email for the confirmation link!');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-slate-50 text-slate-900 p-4">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-8">
            <div className="h-16 w-16 rounded-3xl bg-slate-900 flex items-center justify-center text-white shadow-2xl rotate-3">
                <Shield className="h-8 w-8" />
            </div>
        </div>
        
        <Card className="rounded-[32px] border-none shadow-2xl bg-white overflow-hidden">
          <CardHeader className="p-8 pb-4 text-center">
            <CardTitle className="text-3xl font-black text-slate-900 mb-2 uppercase italic tracking-tighter">
              {isLogin ? 'Enter The Vault' : 'Join The Elite'}
            </CardTitle>
            <CardDescription className="font-medium text-slate-500">
              {isLogin ? 'Secure access to the trading terminal' : 'Create your secure account'}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-8 pt-4">
            <form onSubmit={handleAuth} className="space-y-4">
              {error && (
                <Alert variant="destructive" className="rounded-2xl bg-red-50 border-red-100 text-red-600">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs font-bold uppercase tracking-tight">
                    {error}
                  </AlertDescription>
                </Alert>
              )}

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Email Address</Label>
                <Input
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="rounded-2xl border-slate-100 bg-slate-50/50 h-12 focus:ring-slate-900"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Password</Label>
                <Input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="rounded-2xl border-slate-100 bg-slate-50/50 h-12 focus:ring-slate-900"
                />
              </div>

              {!isLogin && (
                <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-purple-500 ml-1">Referral Code (Required)</Label>
                  <Input
                    type="text"
                    placeholder="VAULT-XXXX"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    required
                    className="rounded-2xl border-purple-100 bg-purple-50/30 h-12 focus:ring-purple-500 font-mono uppercase"
                  />
                </div>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="w-full rounded-2xl h-14 bg-slate-900 hover:bg-slate-800 text-white font-black uppercase tracking-widest transition-all mt-4"
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    {isLogin ? 'Log In' : 'Create Account'}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </form>

            <div className="mt-8 pt-6 border-t border-slate-100 text-center">
              <button
                onClick={() => setIsLogin(!isLogin)}
                className="text-xs font-bold text-slate-400 hover:text-slate-900 uppercase tracking-widest transition-colors"
              >
                {isLogin ? "Don't have an invite? Create Account" : "Already have an account? Log In"}
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
