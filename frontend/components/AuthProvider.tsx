'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRouter } from 'next/navigation';

const AuthContext = createContext<any>(null);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<any>(null);
  const [role, setRole] = useState<string>('user');
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const getUser = async () => {
      console.log("DEBUG: AuthProvider Loaded"); // Force Update
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        setUser(session.user);
        // Fetch profile role & referral code
        const { data: profile, error } = await supabase
          .from('profiles')
          .select('role, referral_code')
          .eq('id', session.user.id)
          .single();
        
        if (error) {
            console.error("PROFILE FETCH ERROR:", error);
            console.log("User ID:", session.user.id);
        } else {
            console.log("Profile Fetched:", profile);
        }

        setRole(profile?.role || 'user');
        setReferralCode(profile?.referral_code || null);
      } else {
        setUser(null);
        setRole('user');
      }
      setLoading(false);
    };

    getUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
        if (session?.user) {
            setUser(session.user);
            const { data: profile } = await supabase
                .from('profiles')
                .select('role, referral_code')
                .eq('id', session.user.id)
                .single();
            setRole(profile?.role || 'user');
            setReferralCode(profile?.referral_code || null);
        } else {
            setUser(null);
            setRole('user');
            setReferralCode(null);
        }
        setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ user, role, referralCode, loading, supabase }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
