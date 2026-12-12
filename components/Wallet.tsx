import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Language } from '../types';
import { TRANSLATIONS } from '../constants';
import {
    Wallet as WalletIcon,
    Lock,
    CheckCircle2,
    Globe,
    X,
    Copy,
    ExternalLink,
    Zap,
    QrCode,
    Award,
    ArrowLeftRight,
    BookOpen,
    Play,
    Trash2,
    AlertCircle,
    Car,
    Stethoscope,
    MapPin,
    Navigation,
    CircleCheck,
    ChevronDown,
    ChevronUp,
    Gift,
    Sparkles,
    RefreshCw,
    Loader2
} from 'lucide-react';

// Legacy trail data remains only for backwards-compatible saved data; it is not rendered.
const INITIAL_TRAILS = [
    {
        id: 'salt-trail',
        name: 'Salt Trail',
        theme: 'Heritage & Origins',
        color: 'from-amber-700 to-amber-900',
        borderColor: 'border-amber-800/40',
        badgeBg: 'bg-amber-100 text-amber-900 border-amber-800/40',
        rewardBorderColor: 'border border-amber-800',
        rewardTextColor: 'text-amber-900',
        rewardHeaderColor: 'text-amber-800',
        reward: '10% off partner locations',
        steps: [
            { id: 'st-1', name: 'Pannonica (Neolithic Settlement)', completed: false },
            { id: 'st-2', name: 'Salt Square', completed: false }
        ]
    },
    {
        id: 'sweet-trail',
        name: 'Sweet Trail',
        theme: 'Local Delicacies',
        color: 'from-pink-500 to-rose-600',
        borderColor: 'border-pink-500/40',
        badgeBg: 'bg-pink-100 text-pink-700 border-pink-400/40',
        rewardBorderColor: 'border border-pink-500',
        rewardTextColor: 'text-pink-700',
        rewardHeaderColor: 'text-pink-600',
        reward: '10% off sweet treat',
        steps: [
            { id: 'sw-1', name: 'Papi Gelato', completed: false },
            { id: 'sw-2', name: 'Sweet House', completed: false },
            { id: 'sw-3', name: 'Palačinkara Bagi', completed: false }
        ]
    },
    {
        id: 'history-trail',
        name: 'History Trail',
        theme: 'Historic Landmarks',
        color: 'from-amber-500 to-orange-600',
        borderColor: 'border-amber-500/40',
        badgeBg: 'bg-amber-100 text-amber-800 border-amber-400/40',
        rewardBorderColor: 'border border-amber-500',
        rewardTextColor: 'text-amber-800',
        rewardHeaderColor: 'text-amber-600',
        reward: 'Exclusive Audio of Kapija tragedy',
        steps: [
            { id: 'ht-1', name: 'Freedom Square', completed: false },
            { id: 'ht-2', name: 'Old Town Clock', completed: false },
            { id: 'ht-3', name: 'Kapija', completed: false }
        ]
    },
    {
        id: 'shopping-trail',
        name: 'Shopping Trail',
        theme: 'Retail & Lifestyle',
        color: 'from-purple-500 to-indigo-600',
        borderColor: 'border-purple-500/40',
        badgeBg: 'bg-purple-100 text-purple-800 border-purple-400/40',
        rewardBorderColor: 'border border-purple-500',
        rewardTextColor: 'text-purple-800',
        rewardHeaderColor: 'text-purple-600',
        reward: 'CineStar combo voucher',
        steps: [
            { id: 'sh-1', name: 'Mercator', completed: false },
            { id: 'sh-2', name: 'R.K. Tuzlanka', completed: false },
            { id: 'sh-3', name: 'Bingo City Center', completed: false }
        ]
    },
    {
        id: 'wise-men-trail',
        name: 'Three Wise Men Trail',
        theme: 'Art & Cultural Giants',
        color: 'from-emerald-500 to-teal-600',
        borderColor: 'border-emerald-500/40',
        badgeBg: 'bg-emerald-100 text-emerald-800 border-emerald-400/40',
        rewardBorderColor: 'border border-emerald-500',
        rewardTextColor: 'text-emerald-800',
        rewardHeaderColor: 'text-emerald-600',
        reward: 'Unreleased video Mesa.mp4',
        steps: [
            { id: 'wm-1', name: 'King Tvrtko Monument', completed: false },
            { id: 'wm-2', name: 'Ismet Mujezinović Gallery', completed: false },
            { id: 'wm-3', name: 'Meša Selimović Monument', completed: false }
        ]
    }
];
import { useNetwork } from '../hooks/useNetwork';
import { motion, AnimatePresence } from 'framer-motion';
import { Html5Qrcode } from 'html5-qrcode';

// Solana Imports
import { ConnectionProvider, WalletProvider, useWallet, useConnection } from '@solana/wallet-adapter-react';
import { WalletModalProvider, WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { SolflareWalletAdapter } from '@solana/wallet-adapter-wallets';
import { clusterApiUrl, LAMPORTS_PER_SOL, Transaction, TransactionInstruction, PublicKey, SystemProgram } from '@solana/web3.js';
import { useGlobalApp } from '../contexts/GlobalAppContext';
import { QUEST_TARGETS, QUEST_TARGET_COORDS, QUEST_PHASES, isPoiRewardUnlocked, SOLANA_DEVNET_NFT_REWARD } from '../constants/questData';
import { findQuestTargetFromQr } from '../utils/qrMatcher';
import { Preferences } from '@capacitor/preferences';
import { useSupabaseAuth } from '../contexts/SupabaseAuthContext';
import { supabase } from '../utils/supabaseClient';
import { getQuestCompletionArgs, isQuestCompletionResult } from '../utils/questBackend';

import '@solana/wallet-adapter-react-ui/styles.css';

interface WalletTransactionHistoryRow {
    signature: string;
    transaction_type: string;
    network: string;
    recorded_at: string;
}

interface WalletProps {
    lang: Language;
    onNavigateToTarget: (target: { name: string; lat: number; lon: number }) => void;
}

interface LedgerEntry {
    id: string;
    timestamp: string;
}

// Inner Content Component to access hooks inside the Providers
const WalletContent: React.FC<{
    lang: Language;
    network: 'mainnet-beta' | 'devnet';
    setNetwork: (net: 'mainnet-beta' | 'devnet') => void;
    onNavigateToTarget: WalletProps['onNavigateToTarget'];
}> = ({ lang, network, setNetwork, onNavigateToTarget }) => {
    const [bamValue, setBamValue] = useState<string>('');
    const [conversionMode, setConversionMode] = useState<'BAM_TO_EUR' | 'EUR_TO_BAM'>('BAM_TO_EUR');
    const [solBalance, setSolBalance] = useState<number | null>(null);
    const [copySuccess, setCopySuccess] = useState(false);

    const [isScanning, setIsScanning] = useState(false);
    const [scannerFeedback, setScannerFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
    const [ledger, setLedger] = useState<LedgerEntry[]>([]);
    const [showClearConfirm, setShowClearConfirm] = useState(false);
    const [playingVideo, setPlayingVideo] = useState<string | null>(null);

    const scannerRef = useRef<Html5Qrcode | null>(null);
    const isOnline = useNetwork();
    const t = TRANSLATIONS[lang];

    const { unlockedRewards, setUnlockedRewards } = useGlobalApp();
    const { user } = useSupabaseAuth();
    const [playingVideoError, setPlayingVideoError] = useState<string | null>(null);

    const currentTarget = useMemo(() => {
        const nextId = QUEST_PHASES.flatMap(phase => phase.ids).find(id => !isPoiRewardUnlocked(id, unlockedRewards));
        return nextId ? QUEST_TARGETS.find(target => target.id === nextId) : undefined;
    }, [unlockedRewards]);

    // Retained temporarily for existing local state, but the obsolete trail UI is hidden.
    const [trails] = useState(INITIAL_TRAILS);
    const [scratchedRewards] = useState<Record<string, boolean>>({});
    const [expandedTrailId, setExpandedTrailId] = useState<string | null>(null);
    const toggleStep = (_trailId: string, _stepId: string) => undefined;
    const handleScratchAction = (_trailId: string, _x: number, _y: number, _canvas: HTMLCanvasElement) => undefined;

    const convertedValue = bamValue
        ? conversionMode === 'BAM_TO_EUR'
            ? (parseFloat(bamValue) / 1.95583).toFixed(2)
            : (parseFloat(bamValue) * 1.95583).toFixed(2)
        : '0.00';

    // Solana hooks
    const { publicKey, connected: solConnected, disconnect, sendTransaction } = useWallet();
    const { connection } = useConnection();

    useEffect(() => {
        let active = true;
        if (!user) {
            setLinkedWalletAddress(null);
            setWalletTransactions([]);
            setWalletSyncMessage(null);
            return () => { active = false; };
        }

        const loadWalletData = async () => {
            const [connectionResult, transactionsResult] = await Promise.all([
                supabase.from('wallet_connections').select('public_key').eq('user_id', user.id).maybeSingle(),
                supabase
                    .from('wallet_transactions')
                    .select('signature, transaction_type, network, recorded_at')
                    .eq('user_id', user.id)
                    .order('recorded_at', { ascending: false })
                    .limit(10),
            ]);
            if (connectionResult.error) throw connectionResult.error;
            if (transactionsResult.error) throw transactionsResult.error;
            if (!active) return;
            setLinkedWalletAddress(connectionResult.data?.public_key ?? null);
            setWalletTransactions(transactionsResult.data);
        };

        void loadWalletData().catch((error: unknown) => {
            console.error('[Wallet] Could not load account wallet data:', error);
            if (active) setWalletSyncMessage(lang === 'bs' ? 'Podaci novčanika nisu učitani.' : 'Wallet account data could not be loaded.');
        });
        return () => { active = false; };
    }, [user, lang]);

    useEffect(() => {
        let active = true;
        if (!user || !publicKey || !solConnected) return () => { active = false; };

        const saveWalletConnection = async () => {
            const address = publicKey.toBase58();
            const { error } = await supabase.from('wallet_connections').upsert({
                user_id: user.id,
                public_key: address,
                network,
            }, { onConflict: 'user_id' });
            if (error) throw error;
            if (active) {
                setLinkedWalletAddress(address);
                setWalletSyncMessage(lang === 'bs' ? 'Novčanik je povezan s računom.' : 'Wallet synced to your account.');
            }
        };

        void saveWalletConnection().catch((error: unknown) => {
            console.error('[Wallet] Could not sync wallet connection:', error);
            if (active) setWalletSyncMessage(lang === 'bs' ? 'Novčanik nije sinhronizovan.' : 'Wallet could not be synced.');
        });
        return () => { active = false; };
    }, [user, publicKey, solConnected, network, lang]);

    // Solana Devnet NFT Reward Testing State
    const [claimedTxSig, setClaimedTxSig] = useState<string | null>(null);
    const [isMinting, setIsMinting] = useState(false);
    const [mintError, setMintError] = useState<string | null>(null);
    const [isAirdropping, setIsAirdropping] = useState(false);
    const [airdropMessage, setAirdropMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [walletSyncMessage, setWalletSyncMessage] = useState<string | null>(null);
    const [linkedWalletAddress, setLinkedWalletAddress] = useState<string | null>(null);
    const [walletTransactions, setWalletTransactions] = useState<WalletTransactionHistoryRow[]>([]);

    // Load Scan History Ledger on init
    useEffect(() => {
        const loadLedger = async () => {
            const { value } = await Preferences.get({ key: 'tuzla_scan_ledger' });
            if (value) {
                try {
                    setLedger(JSON.parse(value));
                } catch {
                    setLedger([]);
                }
            }
        };
        loadLedger();
    }, []);

    // Fetch SOL balance when connected
    useEffect(() => {
        if (!publicKey || !connection) { setSolBalance(null); return; }
        let cancelled = false;
        const fetchBalance = async () => {
            try {
                const lamports = await connection.getBalance(publicKey);
                if (!cancelled) setSolBalance(lamports / LAMPORTS_PER_SOL);
            } catch {
                if (!cancelled) setSolBalance(null);
            }
        };
        fetchBalance();
        const id = connection.onAccountChange(publicKey, (info) => {
            if (!cancelled) setSolBalance(info.lamports / LAMPORTS_PER_SOL);
        });
        return () => {
            cancelled = true;
            connection.removeAccountChangeListener(id);
        };
    }, [publicKey, connection]);

    const handleCopyAddress = () => {
        if (!publicKey) return;
        navigator.clipboard.writeText(publicKey.toBase58());
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 2000);
    };

    // Load saved NFT reward claim state
    useEffect(() => {
        const loadClaimedNft = async () => {
            const { value } = await Preferences.get({ key: 'tuzla_dzeko_nft_claimed' });
            if (value) {
                setClaimedTxSig(value);
            }
        };
        loadClaimedNft();
    }, []);

    // Airdrop 1 SOL on Devnet for testing gas fees
    const handleRequestAirdrop = async () => {
        if (!publicKey || !connection) return;
        setIsAirdropping(true);
        setAirdropMessage(null);
        try {
            const sig = await connection.requestAirdrop(publicKey, 1 * LAMPORTS_PER_SOL);
            await connection.confirmTransaction(sig, 'confirmed');
            setAirdropMessage({ type: 'success', text: '1 SOL Devnet Airdrop confirmed! 🚀' });
            const lamports = await connection.getBalance(publicKey);
            setSolBalance(lamports / LAMPORTS_PER_SOL);
        } catch (err: any) {
            console.warn('Devnet airdrop failed:', err);
            setAirdropMessage({
                type: 'error',
                text: 'Faucet rate-limited. If needed, request SOL at faucet.solana.com'
            });
        } finally {
            setIsAirdropping(false);
        }
    };

    // Mint / Claim Devnet NFT Reward
    const handleClaimDevnetNft = async () => {
        if (!publicKey || !connection || !sendTransaction) {
            setMintError('Please connect your Solflare or Solana wallet first.');
            return;
        }
        if (network !== 'devnet') {
            setNetwork('devnet');
            setMintError('Switched to Devnet. Please retry the claim after the wallet reconnects.');
            return;
        }
        setIsMinting(true);
        setMintError(null);
        try {
            // Solana Memo Program ID: MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr
            const memoProgramId = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
            const memoText = `TuzlaTour reward claim: ${SOLANA_DEVNET_NFT_REWARD.name} | Artwork: ${SOLANA_DEVNET_NFT_REWARD.image}`;

            const tx = new Transaction();
            // Self transfer 0 lamports to ensure wallet compatibility
            tx.add(
                SystemProgram.transfer({
                    fromPubkey: publicKey,
                    toPubkey: publicKey,
                    lamports: 0,
                })
            );
            // Append memo instruction with metadata link
            tx.add(
                new TransactionInstruction({
                    keys: [{ pubkey: publicKey, isSigner: true, isWritable: true }],
                    programId: memoProgramId,
                    data: Buffer.from(memoText, 'utf-8'),
                })
            );

            const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
            tx.recentBlockhash = blockhash;
            tx.feePayer = publicKey;

            const sig = await sendTransaction(tx, connection);
            const confirmation = await connection.confirmTransaction({
                signature: sig,
                blockhash,
                lastValidBlockHeight,
            }, 'confirmed');
            if (confirmation.value.err) throw new Error('Solana transaction failed confirmation.');

            setClaimedTxSig(sig);
            await Preferences.set({ key: 'tuzla_dzeko_nft_claimed', value: sig });

            if (user) {
                const address = publicKey.toBase58();
                try {
                    const { error: connectionError } = await supabase.from('wallet_connections').upsert({
                        user_id: user.id,
                        public_key: address,
                        network,
                    }, { onConflict: 'user_id' });
                    if (connectionError) throw connectionError;

                    const { error: transactionError } = await supabase.from('wallet_transactions').insert({
                        signature: sig,
                        user_id: user.id,
                        public_key: address,
                        network,
                        transaction_type: 'nft_reward_claim',
                        metadata: {
                            reward_id: SOLANA_DEVNET_NFT_REWARD.id,
                            reward_image: SOLANA_DEVNET_NFT_REWARD.image,
                            confirmation_status: 'confirmed',
                        },
                    });
                    if (transactionError) throw transactionError;

                    setLinkedWalletAddress(address);
                    setWalletTransactions((previous) => [{
                        signature: sig,
                        transaction_type: 'nft_reward_claim',
                        network,
                        recorded_at: new Date().toISOString(),
                    }, ...previous.filter((transaction) => transaction.signature !== sig)].slice(0, 10));
                    setWalletSyncMessage(lang === 'bs' ? 'Transakcija potvrđena i sačuvana na računu.' : 'Confirmed transaction saved to your account.');
                } catch (error) {
                    console.error('[Wallet] Confirmed transaction could not be synced:', error);
                    setWalletSyncMessage(lang === 'bs'
                        ? 'Transakcija je potvrđena na Solani, ali se nije mogla sačuvati na računu.'
                        : 'The Solana transaction is confirmed, but could not be saved to your account.');
                }
            } else {
                setWalletSyncMessage(lang === 'bs'
                    ? 'Transakcija je potvrđena. Prijavite se da je sačuvate na računu.'
                    : 'Transaction confirmed. Sign in to save it to your account.');
            }

            try {
                const confetti = (await import('canvas-confetti')).default;
                confetti({
                    particleCount: 100,
                    spread: 80,
                    origin: { y: 0.6 }
                });
            } catch (_) { }
        } catch (err: any) {
            console.error('Error minting NFT reward on Solana Devnet:', err);
            setMintError(err?.message || 'Transaction rejected or failed. Ensure your wallet is connected to Devnet with SOL.');
        } finally {
            setIsMinting(false);
        }
    };

    const shortAddress = (addr: string) => `${addr.slice(0, 4)}...${addr.slice(-4)}`;

    const startScanner = async () => {
        setIsScanning(true);
        setScannerFeedback(null);
        setTimeout(async () => {
            const containerId = 'wallet-reader';
            if (!document.getElementById(containerId)) return;
            try {
                const scanner = new Html5Qrcode(containerId);
                scannerRef.current = scanner;
                await scanner.start(
                    { facingMode: 'environment' },
                    { fps: 12, qrbox: { width: 220, height: 220 } },
                    async (decodedText) => {
                        const trimmed = decodedText?.trim() ?? '';
                        const target = findQuestTargetFromQr(trimmed);

                        if (!target) {
                            setScannerFeedback({
                                text: lang === 'bs'
                                    ? 'Nepoznat QR kod lokacije.'
                                    : 'Unknown location QR code.',
                                type: 'error'
                            });
                            return;
                        }

                        if (!user) {
                            setScannerFeedback({
                                text: lang === 'bs'
                                    ? 'Prijavite se da sačuvate napredak potrage.'
                                    : 'Sign in to save your quest progress.',
                                type: 'error'
                            });
                            return;
                        }

                        try {
                            const position = await new Promise<{ lat: number; lon: number } | null>((resolve) => {
                                if (!navigator.geolocation) {
                                    resolve(null);
                                    return;
                                }
                                navigator.geolocation.getCurrentPosition(
                                    ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
                                    () => resolve(null),
                                    { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
                                );
                            });
                            const args = getQuestCompletionArgs(target.id, trimmed, position);
                            const { data, error } = await supabase.rpc('complete_tuzla_quest', args);
                            if (error) throw error;
                            const completionResponse: unknown = data;
                            if (!isQuestCompletionResult(completionResponse) || !completionResponse.ok) {
                                setScannerFeedback({
                                    text: lang === 'bs'
                                        ? 'Lokacija nije potvrđena. Provjerite GPS i pokušajte ponovo.'
                                        : 'Location could not be verified. Check GPS and try again.',
                                    type: 'error',
                                });
                                return;
                            }

                            if (!unlockedRewards.includes(target.id)) {
                                setUnlockedRewards((previous) => [...previous, target.id]);
                            }

                            const now = new Date();
                            const locale = lang === 'bs' ? 'bs-BA' : 'en-US';
                            const timestamp = `${now.toLocaleDateString(locale, { month: 'short', day: 'numeric' })}, ${now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;
                            if (!ledger.some((item) => item.id === target.id)) {
                                const newLedger = [{ id: target.id, timestamp }, ...ledger];
                                setLedger(newLedger);
                                await Preferences.set({ key: 'tuzla_scan_ledger', value: JSON.stringify(newLedger) });
                            }

                            setScannerFeedback({
                                text: lang === 'bs'
                                    ? `Otključana lokacija: ${target.name.bs}!`
                                    : `Unlocked location: ${target.name.en}!`,
                                type: 'success',
                            });
                            setTimeout(() => setScannerFeedback(null), 3000);
                            stopScanner();
                        } catch (error) {
                            console.error('[Wallet] Quest completion failed:', error);
                            setScannerFeedback({
                                text: lang === 'bs' ? 'Potraga nije mogla biti sačuvana.' : 'Quest progress could not be saved.',
                                type: 'error',
                            });
                        }
                    },
                    () => { }
                );
            } catch (err) {
                console.error("Scanner error", err);
                setIsScanning(false);
                setScannerFeedback({
                    text: lang === 'bs' ? "Nije moguće pokrenuti kameru." : "Could not start camera.",
                    type: 'error'
                });
                setTimeout(() => setScannerFeedback(null), 3000);
            }
        }, 150);
    };

    const stopScanner = () => {
        if (scannerRef.current) {
            scannerRef.current.stop().then(() => {
                scannerRef.current?.clear();
                scannerRef.current = null;
                setIsScanning(false);
            }).catch(e => {
                console.error(e);
                setIsScanning(false);
            });
        } else {
            setIsScanning(false);
        }
    };

    useEffect(() => {
        return () => {
            if (scannerRef.current) {
                scannerRef.current.stop().catch(() => { });
            }
        }
    }, []);

    const handleClearLedger = async () => {
        setLedger([]);
        await Preferences.remove({ key: 'tuzla_scan_ledger' });
        setShowClearConfirm(false);
    };

    return (
        <div className="min-h-screen bg-slate-50/50 pb-32 overflow-x-hidden">
            <div className="max-w-6xl mx-auto p-4 sm:p-8">
                {/* Offline Warning */}
                {!isOnline && (
                    <div className="mb-8 flex items-center gap-3 px-4 py-3 bg-amber-50 border border-amber-200 rounded-2xl animate-pulse">
                        <span className="text-amber-500">📡</span>
                        <p className="text-xs font-bold text-amber-700 uppercase tracking-wide">
                            {t.blockchainOffline}
                        </p>
                    </div>
                )}

                <div className="text-center mb-12">
                    <h1 className="text-4xl font-black text-blue-950 uppercase tracking-tight flex items-center justify-center gap-3">
                        <WalletIcon className="w-10 h-10 text-blue-600" />
                        {t.digitalWalletTitle}
                    </h1>
                    <div className="h-1 w-24 bg-blue-600 mx-auto rounded-full mt-2" />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    {/* ── Left Column: Solana + Scanner + Converter (7 cols on lg) ── */}
                    <div className="lg:col-span-7 space-y-6">

                        {/* Solana Card (Solflare Integration) */}
                        <div className="p-5 sm:p-6 bg-white border border-purple-500 rounded-[2rem] shadow-[0_0_25px_rgba(168,85,247,0.35)] relative overflow-hidden flex flex-col gap-5">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/10 rounded-full blur-2xl pointer-events-none" />

                            {/* Header */}
                            <div className="flex justify-between items-start gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-slate-50 border border-slate-100 shadow-inner shrink-0">
                                        <img src="/assets/Gallery/QuestQRLocations/sologo.png" alt="Solflare" className="w-7 h-7 object-contain" />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-purple-600 uppercase tracking-widest">Solflare Wallet</p>
                                        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-tight">Solana Blockchain</h3>
                                    </div>
                                </div>
                                {/* Clean Network Switcher */}
                                <button
                                    onClick={() => setNetwork(network === 'devnet' ? 'mainnet-beta' : 'devnet')}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl transition-all active:scale-95 shrink-0"
                                    title={`Switch network. Current: ${network}`}
                                >
                                    <div className={`w-2 h-2 rounded-full ${network === 'mainnet-beta' ? 'bg-emerald-500' : 'bg-purple-500'}`} />
                                    <span className="text-[10px] font-black text-slate-600 uppercase tracking-wider">
                                        {network === 'devnet' ? 'DEVNET' : 'MAINNET'}
                                    </span>
                                    <ArrowLeftRight size={10} className="text-slate-400 ml-1" />
                                </button>
                            </div>

                            {/* Wallet Info */}
                            <div className="flex-1 bg-slate-50 rounded-2xl p-4 border border-slate-100">
                                {solConnected && publicKey ? (
                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center">
                                            <p className="text-xs text-slate-400 font-bold uppercase">{t.walletAddress}</p>
                                            <button onClick={handleCopyAddress} className="text-purple-600 hover:text-purple-700 p-1" title="Copy Address">
                                                {copySuccess ? <CheckCircle2 size={14} className="text-emerald-500" /> : <Copy size={14} />}
                                            </button>
                                        </div>
                                        <p className="text-lg font-black text-purple-950 font-mono tracking-tight">{shortAddress(publicKey.toBase58())}</p>
                                        <div className="pt-3 border-t border-slate-200 flex justify-between items-end">
                                            <p className="text-[10px] font-bold text-slate-400 uppercase">{t.solBalance}</p>
                                            <p className="text-xl font-black text-purple-700 leading-none">
                                                {solBalance !== null ? `◎ ${solBalance.toFixed(4)}` : '—'}
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="h-full flex flex-col justify-center">
                                        <p className="text-xs text-slate-400 font-bold uppercase mb-1">Status</p>
                                        <p className="text-sm font-black text-slate-800 uppercase">{t.statusNotConnected}</p>
                                    </div>
                                )}
                            </div>

                            {/* Standardized Action Button */}
                            <div className="h-14 w-full">
                                {solConnected && publicKey ? (
                                    <button
                                        onClick={() => {
                                            if (disconnect) disconnect();
                                        }}
                                        className="w-full h-full bg-slate-800 hover:bg-slate-900 text-white text-xs font-black uppercase tracking-widest rounded-xl shadow-lg transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                                    >
                                        DISCONNECT
                                    </button>
                                ) : (
                                    <div className="w-full h-full [&>.wallet-adapter-button]:w-full [&>.wallet-adapter-button]:h-full [&>.wallet-adapter-button]:justify-center [&>.wallet-adapter-button]:bg-gradient-to-r [&>.wallet-adapter-button]:from-purple-600 [&>.wallet-adapter-button]:to-indigo-600 [&>.wallet-adapter-button]:rounded-x4 [&>.wallet-adapter-button]:text-xs [&>.wallet-adapter-button]:font-black [&>.wallet-adapter-button]:uppercase [&>.wallet-adapter-button]:tracking-widest [&>.wallet-adapter-button]:shadow-lg [&>.wallet-adapter-button]:shadow-purple-500/20 hover:[&>.wallet-adapter-button]:scale-[0.98] [&>.wallet-adapter-button]:transition-all">
                                        <WalletMultiButton />
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* ── Solana Devnet NFT Collectible & Reward Card ── */}
                        <div id="nft-rewards" className="p-5 sm:p-7 bg-gradient-to-b from-slate-900 via-purple-950 to-slate-950 border-2 border-purple-500/60 rounded-[2.2rem] shadow-[0_0_35px_rgba(168,85,247,0.35)] text-white relative overflow-hidden flex flex-col gap-6">
                            <div className="absolute top-0 right-0 w-48 h-48 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
                            <div className="absolute bottom-0 left-0 w-40 h-40 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

                            {/* Header */}
                            <div className="flex justify-between items-start gap-3 relative z-10">
                                <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-purple-500/20 border border-purple-400/40 shadow-inner shrink-0 text-2xl">
                                        ⚽
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-purple-500/30 text-purple-300 border border-purple-400/30">
                                                Solana Devnet NFT
                                            </span>
                                            <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                                                Genesis #11
                                            </span>
                                        </div>
                                        <h3 className="text-base sm:text-lg font-black text-white uppercase tracking-tight mt-1 flex items-center gap-1.5">
                                            {SOLANA_DEVNET_NFT_REWARD.name}
                                        </h3>
                                    </div>
                                </div>
                            </div>

                            {/* Player Card Showcase */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center bg-slate-950/70 border border-purple-400/30 rounded-3xl p-4 sm:p-5 relative z-10 backdrop-blur-sm">
                                {/* Left: Card Visual */}
                                <div className="sm:col-span-5 flex flex-col items-center">
                                    <div className="relative group w-full max-w-[200px] aspect-[3/4] rounded-2xl overflow-hidden border-2 border-purple-400 shadow-2xl shadow-purple-900/50 transition-transform duration-500 hover:scale-105 bg-slate-900 flex items-center justify-center">
                                        <img
                                            src={SOLANA_DEVNET_NFT_REWARD.image}
                                            alt={SOLANA_DEVNET_NFT_REWARD.name}
                                            onError={(event) => {
                                                event.currentTarget.onerror = null;
                                                event.currentTarget.src = '/resources/TuzlaTourAppLogo512x512.png';
                                            }}
                                            className="w-full h-full object-contain"
                                            loading="lazy"
                                        />
                                        {/* Holographic gloss overlay */}
                                        <div className="absolute inset-0 bg-gradient-to-tr from-purple-500/20 via-transparent to-amber-300/20 pointer-events-none" />
                                        <div className="absolute bottom-2 inset-x-2 py-1 px-2 bg-slate-950/80 backdrop-blur-md rounded-lg text-center border border-white/10">
                                            <p className="text-[10px] font-black text-amber-300 tracking-wider uppercase">
                                                Edin Džeko #11
                                            </p>
                                        </div>
                                    </div>
                                    <a
                                        href={SOLANA_DEVNET_NFT_REWARD.image}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-2.5 inline-flex items-center gap-1.5 text-[10px] font-bold text-purple-300 hover:text-white transition-colors"
                                    >
                                        <ExternalLink size={12} />
                                        <span>View reward artwork</span>
                                    </a>
                                </div>

                                {/* Right: Metadata & Stats */}
                                <div className="sm:col-span-7 flex flex-col gap-3">
                                    <div>
                                        <h4 className="text-sm font-black text-purple-200 uppercase tracking-tight">
                                            {SOLANA_DEVNET_NFT_REWARD.title}
                                        </h4>
                                        <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                                            {SOLANA_DEVNET_NFT_REWARD.description[lang] || SOLANA_DEVNET_NFT_REWARD.description.en}
                                        </p>
                                    </div>

                                    {/* Attributes Matrix */}
                                    <div className="grid grid-cols-2 gap-2 text-[10px] font-medium pt-2 border-t border-purple-500/20">
                                        <div className="bg-purple-900/40 rounded-xl p-2 border border-purple-400/20">
                                            <span className="text-purple-300 text-[9px] uppercase block font-bold">Pozicija / Role</span>
                                            <span className="text-white font-black">{SOLANA_DEVNET_NFT_REWARD.position}</span>
                                        </div>
                                        <div className="bg-purple-900/40 rounded-xl p-2 border border-purple-400/20">
                                            <span className="text-purple-300 text-[9px] uppercase block font-bold">Rarity</span>
                                            <span className="text-amber-300 font-black">{SOLANA_DEVNET_NFT_REWARD.rarity}</span>
                                        </div>
                                        <div className="bg-purple-900/40 rounded-xl p-2 border border-purple-400/20">
                                            <span className="text-purple-300 text-[9px] uppercase block font-bold">Network</span>
                                            <span className="text-emerald-400 font-black">Solana Devnet</span>
                                        </div>
                                        <div className="bg-purple-900/40 rounded-xl p-2 border border-purple-400/20">
                                            <span className="text-purple-300 text-[9px] uppercase block font-bold">Standard</span>
                                            <span className="text-white font-black">Devnet memo record</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Minting / Claim Action State */}
                            <div className="space-y-3 relative z-10">
                                {claimedTxSig ? (
                                    <div className="bg-emerald-950/70 border border-emerald-400/40 rounded-2xl p-4 space-y-3">
                                        <div className="flex items-center gap-2 text-emerald-400">
                                            <CheckCircle2 size={18} />
                                            <span className="text-xs font-black uppercase tracking-wider">
                                                NFT Nagrada Uspješno Zabilježena na Solana Devnetu!
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-slate-300 font-mono break-all bg-slate-950/80 p-2.5 rounded-xl border border-emerald-500/20">
                                            TX: {claimedTxSig}
                                        </p>
                                        <div className="flex flex-wrap gap-2 pt-1">
                                            <a
                                                href={`https://explorer.solana.com/tx/${claimedTxSig}?cluster=devnet`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex-1 py-2.5 px-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-lg"
                                            >
                                                <ExternalLink size={14} />
                                                Pregledaj na Solana Exploreru ↗
                                            </a>
                                            <button
                                                onClick={handleClaimDevnetNft}
                                                disabled={isMinting}
                                                className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5 active:scale-95"
                                                title="Ponovo testiraj minting na Devnetu"
                                            >
                                                <RefreshCw size={14} className={isMinting ? 'animate-spin' : ''} />
                                                <span>Ponovi Test</span>
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {/* Mint error feedback */}
                                        {mintError && (
                                            <div className="p-3 bg-rose-950/80 border border-rose-500/40 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                                                <AlertCircle size={16} className="shrink-0" />
                                                <span className="break-words">{mintError}</span>
                                            </div>
                                        )}

                                        {/* Airdrop feedback */}
                                        {airdropMessage && (
                                            <div className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${airdropMessage.type === 'success' ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300' : 'bg-amber-950/80 border-amber-500/40 text-amber-300'}`}>
                                                {airdropMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                                                <span>{airdropMessage.text}</span>
                                            </div>
                                        )}

                                        {solConnected && publicKey ? (
                                            <div className="space-y-2">
                                                {/* Devnet SOL notice & Airdrop button if balance is low */}
                                                {(solBalance === null || solBalance < 0.005) && (
                                                    <div className="flex items-center justify-between p-3 bg-amber-500/10 border border-amber-400/30 rounded-xl text-amber-200 text-xs">
                                                        <span>Za testnu transakciju potreban je besplatan Devnet SOL.</span>
                                                        <button
                                                            onClick={handleRequestAirdrop}
                                                            disabled={isAirdropping}
                                                            className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[10px] uppercase tracking-wider rounded-lg transition-all active:scale-95 flex items-center gap-1 shrink-0 ml-2"
                                                        >
                                                            {isAirdropping ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                                                            <span>{isAirdropping ? 'Šaljem...' : 'Preuzmi 1 Devnet SOL 🪂'}</span>
                                                        </button>
                                                    </div>
                                                )}

                                                {/* Main Mint Action Button */}
                                                <button
                                                    onClick={handleClaimDevnetNft}
                                                    disabled={isMinting}
                                                    className="w-full py-4 bg-gradient-to-r from-purple-500 via-indigo-500 to-pink-500 hover:from-purple-400 hover:via-indigo-400 hover:to-pink-400 text-white font-black text-xs uppercase tracking-widest rounded-2xl shadow-xl shadow-purple-900/40 transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                                                >
                                                    {isMinting ? (
                                                        <>
                                                            <Loader2 size={16} className="animate-spin" />
                                                            <span>Čekam potvrdu u Solflare novčaniku...</span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Sparkles size={16} />
                                                            <span>{lang === 'bs' ? 'Preuzmi NFT na Solana Devnetu ⚽' : 'Claim & Mint NFT on Solana Devnet ⚽'}</span>
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="p-3 bg-slate-950/60 border border-white/10 rounded-xl text-center">
                                                <p className="text-xs text-purple-300 font-bold mb-1">
                                                    Povežite Solflare novčanik iznad kako biste testirali preuzimanje ove NFT nagrade na Solana Devnetu.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* QR Scanner Trigger Card */}
                        <div className="p-5 sm:p-6 bg-white border border-blue-500 rounded-[2rem] shadow-[0_0_25px_rgba(59,130,246,0.35)] relative overflow-hidden flex flex-col gap-5">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full blur-2xl pointer-events-none" />

                            {/* Header */}
                            <div className="flex justify-between items-start gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-slate-50 border border-slate-100 shadow-inner shrink-0">
                                        <QrCode size={24} className="text-blue-600" />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest">{t.explorationTitle}</p>
                                        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-tight">{t.qrLocationScannerTitle}</h3>
                                    </div>
                                </div>
                            </div>

                            {/* Content */}
                            <div className="flex-1 bg-slate-50 rounded-2xl p-4 border border-slate-100 flex items-center">
                                <p className="text-xs text-slate-500 leading-relaxed">
                                    {t.qrScannerDesc}
                                </p>
                            </div>

                            {/* Standardized Action Button */}
                            <button
                                onClick={startScanner}
                                className="w-full h-14 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-widest rounded-xl shadow-lg shadow-blue-500/20 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                            >
                                <QrCode size={16} />
                                {t.startScanner}
                            </button>
                        </div>

                        {/* Currency Converter */}
                        <div className="p-5 sm:p-6 bg-white border border-emerald-100 rounded-[2rem] shadow-xl relative overflow-hidden flex flex-col gap-5">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />

                            {/* Header */}
                            <div className="flex justify-between items-start gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-slate-50 border border-slate-100 shadow-inner shrink-0">
                                        <ArrowLeftRight size={24} className="text-emerald-600" />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">Exchange</p>
                                        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-tight">{t.currencyConverterTitle}</h3>
                                    </div>
                                </div>
                                <button
                                    onClick={() => {
                                        setConversionMode(m => m === 'BAM_TO_EUR' ? 'EUR_TO_BAM' : 'BAM_TO_EUR');
                                        setBamValue('');
                                    }}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl transition-all active:scale-95 shrink-0"
                                    title="Swap currency"
                                >
                                    <span className="text-[10px] font-black text-slate-600 uppercase tracking-wider">
                                        {conversionMode === 'BAM_TO_EUR' ? 'BAM → EUR' : 'EUR → BAM'}
                                    </span>
                                    <ArrowLeftRight size={10} className="text-slate-400 ml-1" />
                                </button>
                            </div>

                            {/* Content */}
                            <div className="flex-1 bg-slate-50 rounded-2xl p-4 border border-slate-100 space-y-3">
                                <div>
                                    <label className="text-[10px] font-bold text-emerald-600 uppercase block mb-1">
                                        {conversionMode === 'BAM_TO_EUR' ? t.enterBamLabel : t.enterEurLabel}
                                    </label>
                                    <input
                                        type="number"
                                        value={bamValue}
                                        onChange={(e) => setBamValue(e.target.value)}
                                        placeholder="0.00"
                                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-slate-800 font-black focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                                    />
                                </div>
                                <div className="pt-3 border-t border-slate-200 flex justify-between items-end">
                                    <div>
                                        <p className="text-[10px] font-bold text-emerald-600 uppercase mb-0.5">
                                            {conversionMode === 'BAM_TO_EUR' ? t.estimatedEurLabel : t.estimatedBamLabel}
                                        </p>
                                        <p className="text-[9px] text-slate-400">{t.conversionRateText}</p>
                                    </div>
                                    <p className="text-xl font-black text-emerald-700 leading-none">
                                        {conversionMode === 'BAM_TO_EUR' ? `€ ${convertedValue}` : `KM ${convertedValue}`}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ── Right Column: Scan History Ledger + Partner Links (5 cols on lg) ── */}
                    <div className="lg:col-span-5 space-y-6">

                        <div className="p-4 sm:p-6 bg-white border border-emerald-200 text-slate-800 rounded-[2rem] shadow-[0_12px_30px_rgba(15,23,42,0.08)] space-y-5">
                            <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
                                <div className="p-2.5 rounded-2xl bg-blue-50 text-blue-700"><MapPin className="w-5 h-5" /></div>
                                <div>
                                    <h3 className="text-sm font-black uppercase tracking-tight">{t.questPanelTitle}</h3>
                                    <p className="text-[11px] text-slate-500">{t.questPanelSubtitle}</p>
                                </div>
                            </div>
                            <div className="space-y-3">
                                {QUEST_PHASES.map((phase) => {
                                    const complete = phase.ids.every(id => isPoiRewardUnlocked(id, unlockedRewards));
                                    const count = phase.ids.filter(id => isPoiRewardUnlocked(id, unlockedRewards)).length;
                                    return (
                                        <div key={phase.number} className={`rounded-2xl border p-3.5 ${complete ? 'border-emerald-300 bg-emerald-50/70' : 'border-slate-200 bg-slate-50'}`}>
                                            <div className="flex items-center justify-between gap-3">
                                                <div><p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{t.questPhaseLabel} {phase.number}: {phase.meta.badge[lang]}</p><p className="text-xs font-bold text-slate-800 mt-0.5">{count}/{phase.ids.length} {t.questLocationsScanned}</p></div>
                                                {complete ? <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700"><CircleCheck className="w-4 h-4" />{t.questSuccess}</span> : <span className="text-[10px] font-bold text-slate-400">{t.questInProgress}</span>}
                                            </div>
                                            <div className="mt-3 h-1.5 rounded-full bg-slate-200 overflow-hidden"><div className={`h-full rounded-full ${phase.meta.colorClass} transition-all`} style={{ width: `${(count / phase.ids.length) * 100}%` }} /></div>
                                        </div>
                                    );
                                })}
                            </div>
                            {currentTarget ? (() => {
                                const coords = QUEST_TARGET_COORDS[currentTarget.id];
                                const name = currentTarget.name[lang] || currentTarget.name.en;
                                return coords ? <button onClick={() => onNavigateToTarget({ name, ...coords })} className="w-full flex items-center justify-between gap-3 rounded-2xl bg-blue-700 hover:bg-blue-800 px-4 py-3.5 text-left text-white transition-colors active:scale-[0.98]"><span><span className="block text-[10px] font-black uppercase tracking-widest text-blue-200">{t.questNextTarget}</span><span className="block text-sm font-black mt-0.5">{name}</span></span><Navigation className="w-5 h-5 shrink-0" /></button> : null;
                            })() : <div className="rounded-2xl bg-emerald-600 px-4 py-4 text-white"><p className="text-sm font-black">{t.questComplete}</p><p className="text-[11px] text-emerald-100 mt-1">{t.questAllPhasesUnlocked}</p></div>}
                        </div>

                        <div className="rounded-[2rem] border border-blue-100 bg-white p-5 shadow-sm">
                            <h3 className="text-sm font-black uppercase tracking-tight text-slate-800">
                                {lang === 'bs' ? 'Sinhronizacija računa' : 'Account sync'}
                            </h3>
                            <p className="mt-2 break-all font-mono text-xs text-slate-600">
                                {linkedWalletAddress ?? (lang === 'bs' ? 'Novčanik nije povezan.' : 'No wallet linked.')}
                            </p>
                            <p role="status" className="mt-2 text-xs text-slate-500">
                                {walletSyncMessage ?? (user
                                    ? (lang === 'bs' ? 'Adresa i potvrđene transakcije čuvaju se na računu.' : 'Wallet address and confirmed transactions are saved to your account.')
                                    : (lang === 'bs' ? 'Prijavite se da sinhronizujete novčanik i transakcije.' : 'Sign in to sync your wallet and transactions.'))}
                            </p>
                            <div className="mt-4 border-t border-slate-100 pt-4">
                                <h4 className="text-xs font-bold text-slate-700">
                                    {lang === 'bs' ? 'Potvrđene transakcije' : 'Confirmed transactions'}
                                </h4>
                                {walletTransactions.length === 0 ? (
                                    <p className="mt-2 text-xs text-slate-400">{lang === 'bs' ? 'Još nema sačuvanih transakcija.' : 'No saved transactions yet.'}</p>
                                ) : (
                                    <ul className="mt-2 space-y-2">
                                        {walletTransactions.map((transaction) => (
                                            <li key={transaction.signature} className="flex items-center justify-between gap-3 text-xs">
                                                <span className="min-w-0">
                                                    <span className="block truncate font-mono text-slate-700">{shortAddress(transaction.signature)}</span>
                                                    <span className="text-slate-400">{new Date(transaction.recorded_at).toLocaleDateString(lang === 'bs' ? 'bs-BA' : 'en-US')} · {transaction.network}</span>
                                                </span>
                                                <a
                                                    href={`https://explorer.solana.com/tx/${transaction.signature}${transaction.network === 'devnet' ? '?cluster=devnet' : ''}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    aria-label={lang === 'bs' ? 'Prikaži transakciju' : 'View transaction'}
                                                    className="shrink-0 text-blue-700 hover:text-blue-900"
                                                >
                                                    <ExternalLink className="h-4 w-4" />
                                                </a>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>

                        {/* Legacy themed trails are intentionally hidden; phases above use real QR progress. */}
                        <div className="hidden">
                            <div className="absolute top-0 right-0 w-44 h-44 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
                            <div className="absolute bottom-0 left-0 w-36 h-36 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

                            {/* Header */}
                            <div className="flex justify-between items-center pb-3 border-b border-slate-100 shrink-0">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600">
                                        <Award className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-1.5">
                                            <h3 className="text-sm font-black uppercase tracking-tight text-slate-800">
                                                Discover Tuzla
                                            </h3>
                                        </div>
                                        <p className="text-[11px] text-slate-500">Themed Quests & Milestone Scratch Rewards</p>
                                    </div>
                                </div>
                                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {trails.filter(t => t.steps.every(s => s.completed)).length}/{trails.length} Complete
                                </span>
                            </div>

                            {/* Trails Accordion List */}
                            <div className="space-y-3.5">
                                {trails.map(trail => {
                                    const completedSteps = trail.steps.filter(s => s.completed).length;
                                    const totalSteps = trail.steps.length;
                                    const progressPercent = Math.round((completedSteps / totalSteps) * 100);
                                    const isComplete = progressPercent === 100;
                                    const isExpanded = expandedTrailId === trail.id;
                                    const isScratched = !!scratchedRewards[trail.id];

                                    return (
                                        <div
                                            key={trail.id}
                                            className={`rounded-2xl border transition-all duration-200 overflow-hidden ${isComplete ? 'border-emerald-400 bg-emerald-50/40 shadow-sm' : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                                                }`}
                                        >
                                            {/* Trail Header Banner */}
                                            <div
                                                onClick={() => setExpandedTrailId(isExpanded ? null : trail.id)}
                                                className="p-3.5 sm:p-4 cursor-pointer hover:bg-slate-100/60 flex flex-col gap-2.5 select-none"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2">
                                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${trail.badgeBg}`}>
                                                            {trail.theme}
                                                        </span>
                                                        <h4 className="text-xs sm:text-sm font-extrabold text-slate-800 tracking-wide">
                                                            {trail.name}
                                                        </h4>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {isComplete && (
                                                            <span className="flex items-center gap-1 text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">
                                                                <CheckCircle2 className="w-3 h-3" />
                                                                100%
                                                            </span>
                                                        )}
                                                        {isExpanded ? (
                                                            <ChevronUp className="w-4 h-4 text-slate-500" />
                                                        ) : (
                                                            <ChevronDown className="w-4 h-4 text-slate-500" />
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Dynamic Progress Bar */}
                                                <div className="space-y-1">
                                                    <div className="flex justify-between text-[10px] text-slate-500 font-semibold">
                                                        <span>Progress</span>
                                                        <span className={isComplete ? 'text-emerald-700 font-bold' : ''}>
                                                            {completedSteps}/{totalSteps} ({progressPercent}%)
                                                        </span>
                                                    </div>
                                                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden p-0.5">
                                                        <motion.div
                                                            className={`h-full rounded-full bg-gradient-to-r ${trail.color}`}
                                                            initial={{ width: 0 }}
                                                            animate={{ width: `${progressPercent}%` }}
                                                            transition={{ duration: 0.4, ease: 'easeOut' }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Expanded Checkpoints & Reward Area */}
                                            <AnimatePresence>
                                                {isExpanded && (
                                                    <motion.div
                                                        initial={{ opacity: 0, height: 0 }}
                                                        animate={{ opacity: 1, height: 'auto' }}
                                                        exit={{ opacity: 0, height: 0 }}
                                                        transition={{ duration: 0.2 }}
                                                        className="px-3.5 pb-4 pt-1 sm:px-4 space-y-3.5 border-t border-slate-200"
                                                    >
                                                        {/* Interactive Checkpoint List */}
                                                        <div className="space-y-2 pt-2">
                                                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                                                                Checkpoints (Tap to Complete)
                                                            </p>
                                                            <div className="space-y-1.5">
                                                                {trail.steps.map((step, idx) => (
                                                                    <div
                                                                        key={step.id}
                                                                        onClick={() => toggleStep(trail.id, step.id)}
                                                                        className={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer ${step.completed
                                                                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium'
                                                                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                                                                            }`}
                                                                    >
                                                                        <div className="flex items-center gap-2.5">
                                                                            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${step.completed
                                                                                ? 'bg-emerald-500 text-white font-black'
                                                                                : 'bg-slate-100 text-slate-500'
                                                                                }`}>
                                                                                {idx + 1}
                                                                            </span>
                                                                            <span className={`text-xs font-medium ${step.completed ? 'line-through text-slate-400' : ''}`}>
                                                                                {step.name}
                                                                            </span>
                                                                        </div>
                                                                        <div className={`w-5 h-5 rounded-lg flex items-center justify-center border transition-all ${step.completed
                                                                            ? 'bg-emerald-500 border-emerald-400 text-white'
                                                                            : 'border-slate-300 bg-slate-50'
                                                                            }`}>
                                                                            {step.completed && <CheckCircle2 className="w-3.5 h-3.5 stroke-[3]" />}
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>

                                                        {/* Reward Section / Scratch-off Card */}
                                                        <div className="pt-2 border-t border-slate-200">
                                                            <div className="flex items-center gap-1.5 mb-2">
                                                                <Gift className={`w-3.5 h-3.5 ${trail.rewardHeaderColor || 'text-amber-600'}`} />
                                                                <span className={`text-[10px] font-black uppercase tracking-wider ${trail.rewardHeaderColor || 'text-amber-600'}`}>
                                                                    Trail Reward
                                                                </span>
                                                            </div>

                                                            {!isComplete ? (
                                                                /* Locked Reward Notice */
                                                                <div className={`p-3 rounded-xl bg-slate-50 ${trail.rewardBorderColor || 'border border-slate-200'} flex items-center justify-between text-slate-500`}>
                                                                    <div className="flex items-center gap-2.5">
                                                                        <div className="p-1.5 rounded-lg bg-slate-200 text-slate-500">
                                                                            <Lock className="w-4 h-4" />
                                                                        </div>
                                                                        <div>
                                                                            <p className={`text-xs font-bold ${trail.rewardTextColor || 'text-slate-700'}`}>Reward Locked</p>
                                                                            <p className="text-[10px] text-slate-500">Complete all checkpoints above to scratch and reveal</p>
                                                                        </div>
                                                                    </div>
                                                                    <span className="text-[11px] font-bold text-slate-500">{progressPercent}%</span>
                                                                </div>
                                                            ) : isScratched ? (
                                                                /* Revealed Reward */
                                                                <motion.div
                                                                    initial={{ scale: 0.95, opacity: 0 }}
                                                                    animate={{ scale: 1, opacity: 1 }}
                                                                    className={`p-3.5 rounded-xl bg-gradient-to-r from-amber-50 to-emerald-50 ${trail.rewardBorderColor || 'border-2 border-amber-400'} text-center space-y-1 relative overflow-hidden`}
                                                                >
                                                                    <p className={`text-[10px] font-black uppercase tracking-wider ${trail.rewardHeaderColor || 'text-amber-600'}`}>Reward Unlocked!</p>
                                                                    <p className={`text-sm font-black ${trail.rewardTextColor || 'text-slate-900'}`}>{trail.reward}</p>
                                                                    <p className="text-[10px] text-emerald-700 font-semibold">Show this screen at partner desk or redeem in app</p>
                                                                </motion.div>
                                                            ) : (
                                                                /* Interactive Scratch-off Card */
                                                                <div className={`relative rounded-xl overflow-hidden ${trail.rewardBorderColor || 'border border-amber-400'} shadow-md bg-gradient-to-br from-amber-50 to-emerald-50 p-4 text-center select-none`}>
                                                                    {/* Background Revealed Reward */}
                                                                    <div className="space-y-1 pointer-events-none py-1">
                                                                        <p className={`text-[10px] font-black uppercase tracking-wider ${trail.rewardHeaderColor || 'text-amber-600'}`}>Congratulations!</p>
                                                                        <p className={`text-sm font-black ${trail.rewardTextColor || 'text-slate-900'}`}>{trail.reward}</p>
                                                                        <p className="text-[10px] text-emerald-700 font-semibold">Trail Completed</p>
                                                                    </div>

                                                                    {/* Scratch Surface Canvas */}
                                                                    <canvas
                                                                        ref={(canvas) => {
                                                                            if (canvas && !canvas.dataset.initialized) {
                                                                                canvas.dataset.initialized = 'true';
                                                                                const ctx = canvas.getContext('2d');
                                                                                if (ctx) {
                                                                                    canvas.width = canvas.offsetWidth;
                                                                                    canvas.height = canvas.offsetHeight;
                                                                                    // Silver scratch foil gradient
                                                                                    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
                                                                                    grad.addColorStop(0, '#64748b');
                                                                                    grad.addColorStop(0.5, '#94a3b8');
                                                                                    grad.addColorStop(1, '#475569');
                                                                                    ctx.fillStyle = grad;
                                                                                    ctx.fillRect(0, 0, canvas.width, canvas.height);

                                                                                    // Text overlay on foil
                                                                                    ctx.fillStyle = '#f8fafc';
                                                                                    ctx.font = 'bold 12px sans-serif';
                                                                                    ctx.textAlign = 'center';
                                                                                    ctx.textBaseline = 'middle';
                                                                                    ctx.fillText('Swipe or drag to reveal', canvas.width / 2, canvas.height / 2);
                                                                                }
                                                                            }
                                                                        }}
                                                                        onMouseMove={(e) => {
                                                                            if (e.buttons === 1) {
                                                                                handleScratchAction(trail.id, e.clientX, e.clientY, e.currentTarget);
                                                                            }
                                                                        }}
                                                                        onTouchMove={(e) => {
                                                                            if (e.touches[0]) {
                                                                                handleScratchAction(trail.id, e.touches[0].clientX, e.touches[0].clientY, e.currentTarget);
                                                                            }
                                                                        }}
                                                                        className="absolute inset-0 w-full h-full cursor-crosshair touch-none rounded-xl"
                                                                    />
                                                                </div>
                                                            )}
                                                        </div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Scan History Ledger */}
                        <div className="p-4 sm:p-6 bg-white border border-amber-400 rounded-[2rem] shadow-[0_0_25px_rgba(251,191,36,0.35)] space-y-4 flex flex-col relative min-h-[380px]">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />

                            <div className="flex justify-between items-center pb-3 border-b border-slate-100 shrink-0">
                                <div className="flex items-center gap-2">
                                    <BookOpen className="w-5 h-5 text-emerald-600" />
                                    <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                                        {t.scanHistoryLedgerTitle}
                                    </h3>
                                </div>
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
                                    {ledger.length} / {QUEST_TARGETS.length}
                                </span>
                            </div>

                            {/* Ledger Entries List */}
                            <div className="flex-1 overflow-y-auto max-h-[400px] pr-1 space-y-3 custom-scrollbar">
                                {ledger.length === 0 ? (
                                    <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3 my-auto">
                                        <div className="w-12 h-12 bg-slate-50 border border-slate-100 rounded-2xl flex items-center justify-center text-slate-400">
                                            <BookOpen size={20} />
                                        </div>
                                        <div>
                                            <p className="text-xs font-black text-slate-700 uppercase">
                                                {t.ledgerEmptyTitle}
                                            </p>
                                            <p className="text-[11px] text-slate-400 mt-1 max-w-[200px] mx-auto leading-relaxed">
                                                {t.ledgerEmptyDesc}
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    ledger.map((entry) => {
                                        const target = QUEST_TARGETS.find(q => q.id === entry.id);
                                        if (!target) return null;
                                        const targetName = target.name[lang] || target.name.en || target.name.bs;
                                        return (
                                            <div
                                                key={entry.id}
                                                className="p-3 bg-slate-50 hover:bg-slate-100/80 border border-slate-100 rounded-2xl flex items-center gap-3 transition-colors group relative"
                                            >
                                                <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-slate-200">
                                                    <img
                                                        src={target.Image}
                                                        alt={targetName}
                                                        className="w-full h-full object-cover"
                                                    />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight truncate">
                                                        {targetName}
                                                    </h4>
                                                    <span className="text-[9px] text-slate-400 font-bold block mt-0.5">
                                                        {entry.timestamp}
                                                    </span>
                                                </div>

                                                {/* Play Reward Video Button */}
                                                {(target as any).video && (
                                                    <button
                                                        onClick={() => { setPlayingVideoError(null); setPlayingVideo((target as any).video); }}
                                                        className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-xl transition-all shrink-0 active:scale-90"
                                                        title={t.watchCinematic}
                                                    >
                                                        <Play size={14} className="fill-emerald-600" />
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>

                            {/* Clear History Trigger */}
                            {ledger.length > 0 && (
                                <div className="pt-3 border-t border-slate-100 shrink-0">
                                    {showClearConfirm ? (
                                        <div className="flex items-center gap-2 bg-red-50 p-2 border border-red-100 rounded-2xl">
                                            <AlertCircle size={16} className="text-red-500 shrink-0" />
                                            <span className="text-[10px] font-bold text-red-700 uppercase flex-grow">
                                                {t.clearHistoryConfirm}
                                            </span>
                                            <button
                                                onClick={handleClearLedger}
                                                className="px-2.5 py-1 bg-red-600 text-white rounded-lg text-[9px] font-black uppercase tracking-wider"
                                            >
                                                {t.yesDelete}
                                            </button>
                                            <button
                                                onClick={() => setShowClearConfirm(false)}
                                                className="px-2.5 py-1 bg-slate-200 text-slate-700 rounded-lg text-[9px] font-black uppercase tracking-wider"
                                            >
                                                {t.cancel}
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            onClick={() => setShowClearConfirm(true)}
                                            className="w-full py-2.5 bg-slate-50 border border-slate-100 hover:bg-red-50 hover:text-red-600 hover:border-red-100 text-slate-400 font-black text-[10px] uppercase tracking-wider rounded-2xl flex items-center justify-center gap-2 active:scale-95 transition-all"
                                        >
                                            <Trash2 size={12} />
                                            {t.clearScanHistory}
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Partner Agencies */}
                        <div className="p-4 sm:p-8 bg-white border border-blue-700 rounded-[2rem] shadow-[0_0_25px_rgba(29,78,216,0.35)] space-y-6 overflow-hidden">
                            <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight flex items-center gap-2">
                                <Globe size={20} className="text-blue-700" />
                                {t.partnerAgenciesTitle}
                            </h2>
                            <div className="space-y-4">
                                <button
                                    onClick={() => window.open('https://gradskiparkingtuzla.vercel.app', '_blank')}
                                    className="w-full h-16 bg-yellow-400 border-2 border-blue-600 font-black rounded-2xl flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all text-sm tracking-widest uppercase hover:bg-yellow-300"
                                    style={{ color: '#1a3a8f', boxShadow: '0 0 18px 4px rgba(37,99,235,0.45), 0 4px 14px rgba(0,0,0,0.12)' }}
                                >
                                    <Car size={20} />
                                    {t.gradskiParkingTuzla}
                                </button>
                                <button
                                    onClick={() => window.open('https://dentist-tuzla.onhercules.app/dentist-tourism/', '_blank')}
                                    className="w-full h-16 bg-white text-blue-600 border-2 border-blue-500 font-black rounded-2xl flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all text-sm tracking-widest uppercase hover:bg-slate-50"
                                >
                                    <Stethoscope size={18} />
                                    {t.dentalTourism}
                                </button>
                                <button
                                    onClick={() => window.open('https://aiso-tuzla.lovable.app/', '_blank')}
                                    className="w-full h-16 bg-blue-600 text-yellow-300 font-black rounded-2xl flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all text-sm tracking-widest uppercase hover:bg-blue-700"
                                >
                                    <img src="/assets/icons/aisologo.webp" alt="AISO Logo" className="w-6 h-6 object-contain" />
                                    AISO TUZLA
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Privacy Disclaimer (Placed at the bottom of the Wallet page) */}
                <div className="mt-12 p-6 sm:p-8 bg-white border border-slate-300 rounded-[2rem] shadow-[0_0_20px_rgba(148,163,184,0.35)] text-xs text-slate-500 leading-relaxed space-y-4">
                    <p className="font-light italic text-slate-500 leading-relaxed">
                        {t.privacyDisclaimerText}
                    </p>
                    <p className="font-bold text-slate-700 uppercase tracking-tight text-xs">{t.privacyKeyPointsTitle}</p>
                    <ul className="list-disc pl-5 space-y-2.5">
                        <li>
                            <span className="font-bold text-slate-700">{t.zeroCustodyTitle}</span> {t.zeroCustodyText}
                        </li>
                        <li>
                            <span className="font-bold text-slate-700">{t.privacyByDesignTitle}</span> {t.privacyByDesignText}
                        </li>
                        <li>
                            <span className="font-bold text-slate-700">{t.noDataStorageTitle}</span> {t.noDataStorageText}
                        </li>
                        <li>
                            <span className="font-bold text-slate-700">{t.onDeviceProcessingTitle}</span> {t.onDeviceProcessingText}
                        </li>
                    </ul>
                </div>
            </div>


            {/* QR SCANNER CONTAINER MODAL OVERLAY */}
            <AnimatePresence>
                {isScanning && (
                    <div className="fixed inset-0 z-[6000] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
                        <div className="relative w-full max-w-md bg-slate-900 border border-white/10 rounded-[2.5rem] overflow-hidden p-6 flex flex-col items-center">
                            {/* Header */}
                            <div className="w-full flex justify-between items-center mb-6">
                                <div>
                                    <h3 className="text-lg font-black text-white uppercase tracking-wider">
                                        {t.qrLocationScannerTitle}
                                    </h3>
                                    <p className="text-xs text-slate-400 font-medium mt-0.5">
                                        {t.scanLocationToUnlock}
                                    </p>
                                </div>
                                <button
                                    onClick={stopScanner}
                                    className="p-2 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-full transition-all active:scale-95"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            {/* Camera Viewport */}
                            <div className="relative w-full aspect-square bg-black rounded-3xl overflow-hidden border-2 border-purple-500/30">
                                <div id="wallet-reader" className="w-full h-full"></div>

                                {/* Overlay Scanning Guide */}
                                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                                    <div className="w-48 h-48 border-2 border-dashed border-purple-500/40 rounded-2xl relative">
                                        {/* Corners */}
                                        <div className="absolute top-0 left-0 w-4 h-4 border-t-4 border-l-4 border-purple-400 -translate-x-1 -translate-y-1 rounded-tl-md"></div>
                                        <div className="absolute top-0 right-0 w-4 h-4 border-t-4 border-r-4 border-purple-400 translate-x-1 -translate-y-1 rounded-tr-md"></div>
                                        <div className="absolute bottom-0 left-0 w-4 h-4 border-b-4 border-l-4 border-purple-400 -translate-x-1 translate-y-1 rounded-bl-md"></div>
                                        <div className="absolute bottom-0 right-0 w-4 h-4 border-b-4 border-r-4 border-purple-400 translate-x-1 translate-y-1 rounded-br-md"></div>

                                        {/* Laser line animation */}
                                        <div className="absolute left-0 right-0 h-1 bg-purple-400/80 animate-scanner-laser top-[10%]"></div>
                                    </div>
                                </div>
                            </div>

                            {/* Hint */}
                            <p className="text-[10px] text-purple-400 font-bold uppercase tracking-widest mt-6 animate-pulse">
                                {t.positionCodeInFrame}
                            </p>
                        </div>
                    </div>
                )}
            </AnimatePresence>

            {/* SCANNER FEEDBACK TOAST */}
            <AnimatePresence>
                {scannerFeedback && (
                    <motion.div
                        initial={{ y: 50, opacity: 0, scale: 0.95 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: 50, opacity: 0, scale: 0.95 }}
                        transition={{ type: 'spring', stiffness: 370, damping: 24 }}
                        className={`fixed bottom-24 left-6 right-6 z-[6500] p-5 rounded-3xl shadow-[0_20px_50px_rgba(15,23,42,0.35)] flex items-center gap-4 ${scannerFeedback.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'}`}
                    >
                        <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 bg-white/20">
                            {scannerFeedback.type === 'success' ? <Award className="w-6 h-6 text-white" /> : <X className="w-6 h-6 text-white" />}
                        </div>
                        <div className="flex-1">
                            <span className="text-[10px] font-black uppercase tracking-widest block mb-1">
                                {scannerFeedback.type === 'success'
                                    ? (lang === 'bs' ? 'Uspješno' : 'Success')
                                    : (lang === 'bs' ? 'Greška' : 'Error')}
                            </span>
                            <span className="text-sm font-black uppercase leading-none tracking-tight">{scannerFeedback.text}</span>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* VIDEO PLAYER MODAL */}
            <AnimatePresence>
                {playingVideo && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[7000] bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-center p-0 sm:p-6"
                    >
                        {(() => {
                            const isVertical = playingVideo.includes('Mesa');
                            return (
                                <div className={`w-full bg-black border-0 sm:border border-white/15 overflow-hidden shadow-2xl flex flex-col h-full sm:h-auto ${
                                    isVertical
                                        ? 'sm:max-w-[420px] sm:max-h-[92vh] rounded-none sm:rounded-[2.5rem]'
                                        : 'sm:max-w-2xl rounded-none sm:rounded-[2.5rem]'
                                }`}>
                                    <div className="p-3.5 sm:p-4 flex items-center justify-between border-b border-white/10 bg-white/5 shrink-0">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center border border-amber-400/30">
                                                <Play className="w-4 h-4 fill-amber-400" />
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-black uppercase text-amber-400 tracking-wider block">
                                                    {lang === 'bs' ? 'Cinematic Video' : 'Cinematic Video'}
                                                </span>
                                                <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-tight truncate max-w-[200px] sm:max-w-xs">
                                                    {(() => {
                                                        const target = QUEST_TARGETS.find(q => (q as any).video === playingVideo);
                                                        return target ? (target.name[lang as keyof typeof target.name] || target.name.en || target.name.bs) : (playingVideo.includes('Mesa') ? 'Meša Selimović' : 'Cinematic Video');
                                                    })()}
                                                </h3>
                                            </div>
                                        </div>

                                        <button
                                            onClick={() => { setPlayingVideo(null); setPlayingVideoError(null); }}
                                            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                                            aria-label="Close"
                                        >
                                            <X className="w-5 h-5" />
                                        </button>
                                    </div>

                                    <div className={`relative w-full bg-black flex items-center justify-center overflow-hidden ${
                                        isVertical
                                            ? 'flex-1 sm:flex-none sm:aspect-[9/16] sm:max-h-[75vh]'
                                            : 'flex-1 sm:flex-none aspect-video sm:max-h-[60vh]'
                                    }`}>
                                        {playingVideoError ? (
                                            <div className="text-center p-6 space-y-2">
                                                <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
                                                <p className="text-xs text-rose-300 font-bold">{playingVideoError}</p>
                                            </div>
                                        ) : (
                                            <video
                                                src={playingVideo}
                                                autoPlay
                                                controls
                                                playsInline
                                                preload="auto"
                                                onError={() => setPlayingVideoError(lang === 'bs' ? 'Neuspjelo učitavanje videa.' : 'Failed to load video.')}
                                                className={`w-full h-full ${isVertical ? 'object-cover sm:object-contain' : 'object-contain'}`}
                                            />
                                        )}
                                    </div>

                                    <div className="p-3.5 sm:p-4 border-t border-white/10 bg-white/5 flex items-center justify-between shrink-0">
                                        <span className="text-[11px] sm:text-xs font-bold text-slate-400 truncate max-w-[170px] sm:max-w-none">
                                            {lang === 'bs' ? 'Tuzla Tour Video Vodič' : 'Tuzla Tour Video Guide'}
                                        </span>
                                        <button
                                            onClick={() => { setPlayingVideo(null); setPlayingVideoError(null); }}
                                            className="px-5 sm:px-6 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 font-black text-xs uppercase tracking-wider hover:scale-105 active:scale-95 transition-all cursor-pointer"
                                        >
                                            {lang === 'bs' ? 'Zatvori Video' : 'Close Video'}
                                        </button>
                                    </div>
                                </div>
                            );
                        })()}
                    </motion.div>
                )}
            </AnimatePresence>

            <style>{`
                @keyframes laser-move {
                    0% { top: 10%; }
                    50% { top: 90%; }
                    100% { top: 10%; }
                }
                .animate-scanner-laser {
                    animation: laser-move 2.5s ease-in-out infinite;
                }
            `}</style>
        </div>
    );
};

// Main Export Component wrapping contents in Solana Providers
const Wallet: React.FC<WalletProps> = ({ lang, onNavigateToTarget }) => {
    const [network, setNetwork] = useState<'mainnet-beta' | 'devnet'>('devnet');

    const endpoint = useMemo(() => {
        if (network === 'mainnet-beta') {
            return 'https://api.mainnet-beta.solana.com';
        }
        return clusterApiUrl('devnet');
    }, [network]);

    const wallets = useMemo(() => [
        new SolflareWalletAdapter()
    ], []);

    return (
        <ConnectionProvider endpoint={endpoint}>
            <WalletProvider wallets={wallets} autoConnect>
                <WalletModalProvider>
                    <WalletContent lang={lang} network={network} setNetwork={setNetwork} onNavigateToTarget={onNavigateToTarget} />
                </WalletModalProvider>
            </WalletProvider>
        </ConnectionProvider>
    );
};

export default Wallet;
