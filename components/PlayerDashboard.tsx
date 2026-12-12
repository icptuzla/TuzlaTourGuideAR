import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, LoaderCircle, MapPin, Trophy, Wallet } from 'lucide-react';
import { Language } from '../types';
import { GRAND_FINALE_POIS, PHASE_1_POIS, PHASE_2_POIS, PHASE_3_POIS, QUEST_TARGETS, QUEST_TARGET_COORDS, isPoiRewardUnlocked } from '../constants/questData';
import { useSupabaseAuth } from '../contexts/SupabaseAuthContext';
import { supabase } from '../utils/supabaseClient';

interface PlayerDashboardProps {
  lang: Language;
  onNavigateToTarget: (target: { name: string; lat: number; lon: number }) => void;
  onNavigateToAccount: () => void;
}

const QUEST_ORDER = [...PHASE_1_POIS, ...PHASE_2_POIS, ...PHASE_3_POIS, ...GRAND_FINALE_POIS];

const PlayerDashboard: React.FC<PlayerDashboardProps> = ({ lang, onNavigateToTarget, onNavigateToAccount }) => {
  const { user } = useSupabaseAuth();
  const [unlockedRewards, setUnlockedRewards] = useState<string[]>([]);
  const [totalXp, setTotalXp] = useState(0);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isBosnian = lang === 'bs';

  useEffect(() => {
    let active = true;
    if (!user) {
      setLoading(false);
      return () => { active = false; };
    }

    const loadDashboard = async () => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const [profileResult, completionResult, xpResult, walletResult] = await Promise.all([
          supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle(),
          supabase.from('quest_completions').select('quest_id').eq('player_id', user.id),
          supabase.from('xp_transactions').select('amount').eq('user_id', user.id),
          supabase.from('wallet_connections').select('public_key').eq('user_id', user.id).maybeSingle(),
        ]);
        if (profileResult.error) throw profileResult.error;
        if (completionResult.error) throw completionResult.error;
        if (xpResult.error) throw xpResult.error;
        if (walletResult.error) throw walletResult.error;
        if (!active) return;

        setDisplayName(profileResult.data?.display_name ?? null);
        setUnlockedRewards(completionResult.data.map((completion) => completion.quest_id));
        setTotalXp(xpResult.data.reduce((sum, transaction) => sum + transaction.amount, 0));
        setWalletAddress(walletResult.data?.public_key ?? null);
      } catch (error) {
        console.error('[Dashboard] Could not load player data:', error);
        if (active) setErrorMessage(isBosnian ? 'Napredak se trenutno ne može učitati.' : 'Could not load your progress right now.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadDashboard();
    return () => { active = false; };
  }, [user, isBosnian]);

  const completedCount = useMemo(() => QUEST_ORDER.filter((id) => isPoiRewardUnlocked(id, unlockedRewards)).length, [unlockedRewards]);
  const nextTarget = useMemo(() => {
    const nextId = QUEST_ORDER.find((id) => !isPoiRewardUnlocked(id, unlockedRewards));
    const target = QUEST_TARGETS.find((quest) => quest.id === nextId);
    const coordinates = nextId ? QUEST_TARGET_COORDS[nextId] : undefined;
    return target && coordinates ? { name: target.name[lang] || target.name.en, ...coordinates } : null;
  }, [unlockedRewards, lang]);

  if (!user) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <Trophy className="mx-auto h-10 w-10 text-amber-500" />
          <h2 className="mt-3 text-xl font-black text-slate-900">{isBosnian ? 'Napredak igrača' : 'Player progress'}</h2>
          <p className="mt-2 text-sm text-slate-600">{isBosnian ? 'Prijavite se da sačuvate napredak potrage na svom računu.' : 'Sign in to save your quest progress to your account.'}</p>
          <button onClick={onNavigateToAccount} className="mt-5 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white hover:bg-blue-800">
            {isBosnian ? 'Prijavi se' : 'Sign in'}
          </button>
        </div>
      </section>
    );
  }

  if (loading) {
    return <div className="flex min-h-[50vh] items-center justify-center text-blue-900"><LoaderCircle className="mr-2 h-5 w-5 animate-spin" />{isBosnian ? 'Učitavanje napretka…' : 'Loading progress…'}</div>;
  }

  return (
    <section className="mx-auto w-full max-w-4xl space-y-5 px-4 py-8 sm:px-6">
      <div>
        <h2 className="text-2xl font-black text-slate-900">{isBosnian ? `Zdravo${displayName ? `, ${displayName}` : ''}!` : `Welcome${displayName ? `, ${displayName}` : ''}!`}</h2>
        <p className="text-sm text-slate-500">{isBosnian ? 'Tvoj napredak je sinhronizovan s računom.' : 'Your progress is synced to your account.'}</p>
      </div>

      {errorMessage && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{errorMessage}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-blue-700"><MapPin className="h-5 w-5" /><span className="text-sm font-bold">{isBosnian ? 'Lokacije završene' : 'Locations completed'}</span></div>
          <p className="mt-3 text-3xl font-black text-slate-900">{completedCount}<span className="text-base font-bold text-slate-400"> / {QUEST_ORDER.length}</span></p>
        </div>
        <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-amber-600"><Trophy className="h-5 w-5" /><span className="text-sm font-bold">XP</span></div>
          <p className="mt-3 text-3xl font-black text-slate-900">{totalXp}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-slate-700"><Wallet className="h-5 w-5" /><span className="font-bold">{isBosnian ? 'Povezani novčanik' : 'Linked wallet'}</span></div>
        <p className="mt-2 break-all text-sm text-slate-600">{walletAddress ?? (isBosnian ? 'Novčanik još nije povezan.' : 'No wallet linked yet.')}</p>
      </div>

      {nextTarget ? (
        <button onClick={() => onNavigateToTarget(nextTarget)} className="flex w-full items-center justify-between gap-4 rounded-2xl bg-blue-700 px-5 py-4 text-left text-white hover:bg-blue-800">
          <span><span className="block text-xs font-bold uppercase tracking-wider text-blue-200">{isBosnian ? 'Sljedeća lokacija' : 'Next quest target'}</span><span className="mt-1 block font-black">{nextTarget.name}</span></span>
          <ArrowRight className="h-5 w-5 shrink-0" />
        </button>
      ) : (
        <div className="rounded-2xl bg-emerald-600 px-5 py-4 font-bold text-white">{isBosnian ? 'Čestitamo, završili ste sve lokacije!' : 'Congratulations, you completed every location!'}</div>
      )}
    </section>
  );
};

export default PlayerDashboard;
