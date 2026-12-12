import React, { useState } from 'react';
import { ArrowRight, LoaderCircle, LogIn, LogOut, UserRound } from 'lucide-react';
import { Language } from '../types';
import { useSupabaseAuth } from '../contexts/SupabaseAuthContext';
import { supabase } from '../utils/supabaseClient';

interface AccountPageProps {
  lang: Language;
  onNavigateToDashboard: () => void;
}

const AccountPage: React.FC<AccountPageProps> = ({ lang, onNavigateToDashboard }) => {
  const { user, loading } = useSupabaseAuth();
  const [isSignUp, setIsSignUp] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const isBosnian = lang === 'bs';

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage(null);

    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: displayName.trim() } },
        });
        if (error) throw error;
        setMessage({
          text: data.session
            ? (isBosnian ? 'Račun je napravljen.' : 'Your account has been created.')
            : (isBosnian ? 'Provjerite e-poštu da potvrdite račun.' : 'Check your email to confirm your account.'),
          error: false,
        });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        setMessage({ text: isBosnian ? 'Uspješno ste prijavljeni.' : 'You are signed in.', error: false });
      }
    } catch (error) {
      console.error('[Account] Authentication failed:', error);
      setMessage({
        text: error instanceof Error ? error.message : (isBosnian ? 'Prijava nije uspjela.' : 'Authentication failed.'),
        error: true,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setMessage(null);
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error('[Account] Sign out failed:', error);
      setMessage({ text: error.message, error: true });
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-blue-900">
        <LoaderCircle className="mr-2 h-5 w-5 animate-spin" />
        {isBosnian ? 'Učitavanje računa…' : 'Loading account…'}
      </div>
    );
  }

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-2xl bg-blue-50 p-3 text-blue-700"><UserRound className="h-6 w-6" /></div>
          <div>
            <h2 className="text-xl font-black text-slate-900">{isBosnian ? 'Tvoj račun' : 'Your account'}</h2>
            <p className="text-sm text-slate-500">
              {isBosnian ? 'Sinhronizuj napredak potrage i povezani novčanik.' : 'Sync quest progress and your linked wallet.'}
            </p>
          </div>
        </div>

        {user ? (
          <div className="space-y-5">
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{isBosnian ? 'Prijavljeni ste kao' : 'Signed in as'}</p>
              <p className="mt-1 break-all font-bold text-slate-900">{user.email}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button onClick={onNavigateToDashboard} className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white hover:bg-blue-800">
                {isBosnian ? 'Prikaži napredak' : 'View progress'} <ArrowRight className="h-4 w-4" />
              </button>
              <button onClick={handleSignOut} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
                <LogOut className="h-4 w-4" /> {isBosnian ? 'Odjavi se' : 'Sign out'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignUp && (
              <label className="block text-sm font-bold text-slate-700">
                {isBosnian ? 'Ime za prikaz' : 'Display name'}
                <input
                  autoComplete="name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  required
                  maxLength={80}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
            )}
            <label className="block text-sm font-bold text-slate-700">
              {isBosnian ? 'E-pošta' : 'Email'}
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <label className="block text-sm font-bold text-slate-700">
              {isBosnian ? 'Lozinka' : 'Password'}
              <input
                type="password"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
              {isSignUp && <span className="mt-1 block text-xs font-normal text-slate-500">{isBosnian ? 'Najmanje 8 znakova.' : 'At least 8 characters.'}</span>}
            </label>
            {message && (
              <p role={message.error ? 'alert' : 'status'} className={`rounded-xl px-3 py-2 text-sm ${message.error ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                {message.text}
              </p>
            )}
            <button type="submit" disabled={isSubmitting} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 font-bold text-white hover:bg-blue-800 disabled:opacity-60">
              {isSubmitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
              {isSignUp ? (isBosnian ? 'Napravi račun' : 'Create account') : (isBosnian ? 'Prijavi se' : 'Sign in')}
            </button>
            <p className="text-center text-sm text-slate-600">
              {isSignUp ? (isBosnian ? 'Već imaš račun?' : 'Already have an account?') : (isBosnian ? 'Nemaš račun?' : 'New here?')}{' '}
              <button
                type="button"
                onClick={() => { setIsSignUp(!isSignUp); setMessage(null); }}
                className="font-bold text-blue-700 underline underline-offset-2"
              >
                {isSignUp ? (isBosnian ? 'Prijavi se' : 'Sign in') : (isBosnian ? 'Napravi račun' : 'Create an account')}
              </button>
            </p>
          </form>
        )}

        {message && user && (
          <p role={message.error ? 'alert' : 'status'} className={`mt-4 rounded-xl px-3 py-2 text-sm ${message.error ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
};

export default AccountPage;
