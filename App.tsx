
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getChampions, getSplashImageUrl, getChampionImageUrl, getItemImageUrl } from './services/apiService';
import { Champion, AppMode, GameState, AnalysisResponse, Language, translations, BannedChamp, ROLE_TAGS } from './types';
import { ChampionGrid } from './components/ChampionGrid';
import { StrategicAdvisor } from './components/StrategicAdvisor';
import { analyzeComposition } from './services/geminiService';
import { getConnection, getChampSelect, getSummoner, buildChampionIdMap, sessionToGameState } from './services/lcuService';
import type { LCUSummoner } from './services/lcuService';

const App: React.FC = () => {
  const [language, setLanguage] = useState<Language>('PT');
  const [champions, setChampions] = useState<Record<string, Champion>>({});
  const [mode, setMode] = useState<AppMode>('CHAMP_SELECT');
  
  // Search debouncing states
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

  const [gameState, setGameState] = useState<GameState>({
    playerChampion: null,
    allies: [],
    enemies: [],
    banned: [],
    isSynced: true,
    clientStatus: 'SEARCHING'
  });
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [playerRole, setPlayerRole] = useState('Top');
  const [hudVisible, setHudVisible] = useState(true);
  const [summoner, setSummoner] = useState<LCUSummoner | null>(null);
  const [teamGridMode, setTeamGridMode] = useState<'ally' | 'enemy'>('ally');
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<{ prompt(): Promise<{ outcome: string }> } | null>(null);
  const lastAutoAnalysis = useRef(0);

  const PWA_DISMISS_KEY = 'pwa-install-dismissed';
  const PWA_DISMISS_DAYS = 7;

  const t = translations[language];

  // PWA: popup "Adicionar à tela inicial" ao abrir no celular
  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    const dismissed = localStorage.getItem(PWA_DISMISS_KEY);
    if (dismissed) {
      const ts = parseInt(dismissed, 10);
      if (!Number.isNaN(ts) && Date.now() - ts < PWA_DISMISS_DAYS * 24 * 60 * 60 * 1000) return;
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as unknown as { prompt(): Promise<{ outcome: string }> });
      setShowInstallPrompt(true);
    };
    const onInstalled = () => setShowInstallPrompt(false);

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    const t = isMobile ? setTimeout(() => setShowInstallPrompt(true), 1500) : undefined;

    return () => {
      if (t) clearTimeout(t);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredInstallPrompt) {
      await deferredInstallPrompt.prompt();
      setShowInstallPrompt(false);
      setDeferredInstallPrompt(null);
    } else {
      setShowInstallPrompt(false);
    }
  };
  const handleInstallDismiss = () => {
    setShowInstallPrompt(false);
    localStorage.setItem(PWA_DISMISS_KEY, String(Date.now()));
  };

  const isQuotaError = (e: unknown) => {
    const msg = String((e as Error)?.message ?? '');
    const code = (e as { error?: { code?: number } })?.error?.code;
    return code === 429 || /\b429\b|quota|RESOURCE_EXHAUSTED/i.test(msg);
  };
  const isParseError = (e: unknown) => (e as Error)?.message === 'ANALYSIS_PARSE_ERROR';

  // Tecla End: mostrar/ocultar HUD no modo IN_GAME
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'End' && mode === 'IN_GAME') {
        setHudVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mode]);

  // Effect for debouncing the search query
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchQuery(searchTerm);
    }, 300);

    return () => {
      clearTimeout(handler);
    };
  }, [searchTerm]);

  useEffect(() => {
    getChampions(language).then(setChampions);
  }, [language]);

  // Detecção real do cliente League via proxy LCU
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      const conn = await getConnection();
      if (cancelled) return;
      setGameState(prev => ({
        ...prev,
        clientStatus: conn.connected ? 'CONNECTED' : 'SEARCHING'
      }));
    };
    poll();
    const interval = setInterval(poll, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  // Sincronização real com a Champ Select via LCU quando "Sincronização ativa"
  useEffect(() => {
    if (!gameState.isSynced || gameState.clientStatus !== 'CONNECTED' || mode !== 'CHAMP_SELECT') return;
    const champIdMap = buildChampionIdMap(champions as Record<string, { id: string; key: string }>);
    if (Object.keys(champIdMap).length === 0) return;

    let cancelled = false;
    const sync = async () => {
      const session = await getChampSelect();
      if (cancelled || !session) return;
      const { allies, enemies, banned } = sessionToGameState(session, champIdMap);
      setGameState(prev => ({
        ...prev,
        allies,
        enemies,
        banned
      }));
    };
    sync();
    const interval = setInterval(sync, 1500);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [gameState.isSynced, gameState.clientStatus, mode, champions]);

  // Perfil do jogo (modo DASHBOARD): buscar summoner quando cliente conectado
  useEffect(() => {
    if (gameState.clientStatus !== 'CONNECTED') {
      setSummoner(null);
      return;
    }
    let cancelled = false;
    const load = async () => {
      const data = await getSummoner();
      if (cancelled) return;
      setSummoner(data);
    };
    load();
    const interval = setInterval(load, 10_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [gameState.clientStatus]);

  const handleToggleEnemy = (id: string) => {
    setGameState(prev => {
      const isSelected = prev.enemies.includes(id);
      if (isSelected) return { ...prev, enemies: prev.enemies.filter(x => x !== id) };
      if (prev.allies.includes(id) || prev.banned.some(b => b.id === id)) return prev;
      if (prev.enemies.length >= 5) return prev;
      return { ...prev, enemies: [...prev.enemies, id] };
    });
  };

  const handleToggleAlly = (id: string) => {
    setGameState(prev => {
      const isSelected = prev.allies.includes(id);
      if (isSelected) return { ...prev, allies: prev.allies.filter(x => x !== id) };
      if (prev.enemies.includes(id) || prev.banned.some(b => b.id === id)) return prev;
      if (prev.allies.length >= 4) return prev;
      return { ...prev, allies: [...prev.allies, id] };
    });
  };

  const handleToggleBanned = (id: string) => {
    setGameState(prev => {
      const index = prev.banned.findIndex(b => b.id === id);
      if (index > -1) {
        return { ...prev, banned: prev.banned.filter(b => b.id !== id) };
      }
      if (prev.allies.includes(id) || prev.enemies.includes(id)) return prev;
      if (prev.banned.length >= 10) return prev;
      return { ...prev, banned: [...prev.banned, { id, note: '' }] };
    });
  };

  const handleUpdateBanNote = (id: string, note: string) => {
    setGameState(prev => ({
      ...prev,
      banned: prev.banned.map(b => b.id === id ? { ...b, note } : b)
    }));
  };

  const handleRequestAnalysis = async () => {
    if (poolForRole.length === 0) return;
    setAnalysisError(null);
    setLoadingAnalysis(true);
    try {
      const res = await analyzeComposition(
        playerRole,
        gameState.allies,
        gameState.enemies,
        poolForRole,
        language
      );
      setAnalysis(res);
    } catch (err) {
      console.error("AI Analysis failed:", err);
      if (isQuotaError(err)) setAnalysisError(t.quotaExceeded);
      else if (isParseError(err)) setAnalysisError(t.analysisIncomplete);
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const clearSelection = () => {
    setGameState(prev => ({
      ...prev,
      playerChampion: null,
      allies: [],
      enemies: [],
      banned: [],
      isSynced: false
    }));
    setAnalysis(null);
    setAnalysisError(null);
    setSearchTerm('');
    setDebouncedSearchQuery('');
  };

  const filteredChampList = useMemo(() => {
    const list = Object.values(champions) as Champion[];
    if (!debouncedSearchQuery.trim()) return list;
    const query = debouncedSearchQuery.toLowerCase();
    return list.filter((c: Champion) => 
      c.name.toLowerCase().includes(query) || 
      c.id.toLowerCase().includes(query)
    );
  }, [champions, debouncedSearchQuery]);

  const allChampList = useMemo(() => Object.values(champions) as Champion[], [champions]);
  const bannedIds = useMemo(() => gameState.banned.map(b => b.id), [gameState.banned]);

  /** Pool da sua role: campeões jogáveis nessa posição que ainda não foram banidos/escolhidos. Vai estreitando a cada pick/ban. */
  const poolForRole = useMemo(() => {
    const tags = ROLE_TAGS[playerRole] || [];
    const blocked = new Set([...bannedIds, ...gameState.allies, ...gameState.enemies]);
    return allChampList.filter(
      (c) => (c.tags?.length ? c.tags.some((t) => tags.includes(t)) : false) && !blocked.has(c.id)
    );
  }, [playerRole, bannedIds, gameState.allies, gameState.enemies, allChampList]);

  // Análise automática quando "Sincronização ativa" está ligada: dispara após mudança no draft, com debounce e cooldown
  useEffect(() => {
    if (!gameState.isSynced || mode !== 'CHAMP_SELECT') return;
    if (poolForRole.length === 0) return;
    if (gameState.enemies.length === 0 && gameState.allies.length === 0) return;

    const COOLDOWN_MS = 25_000;
    const DEBOUNCE_MS = 1_500;
    if (Date.now() - lastAutoAnalysis.current < COOLDOWN_MS) return;

    const timer = setTimeout(async () => {
      if (Date.now() - lastAutoAnalysis.current < COOLDOWN_MS) return;
      lastAutoAnalysis.current = Date.now();
      setAnalysisError(null);
      setLoadingAnalysis(true);
      try {
        const res = await analyzeComposition(
          playerRole,
          gameState.allies,
          gameState.enemies,
          poolForRole,
          language
        );
        setAnalysis(res);
      } catch (err) {
        console.error('AI Analysis failed:', err);
        if (String((err as Error)?.message ?? '').includes('429') || (err as { error?: { code?: number } })?.error?.code === 429) {
          setAnalysisError(translations[language].quotaExceeded);
        } else if ((err as Error)?.message === 'ANALYSIS_PARSE_ERROR') {
          setAnalysisError(translations[language].analysisIncomplete);
        }
      } finally {
        setLoadingAnalysis(false);
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [
    gameState.isSynced,
    mode,
    poolForRole,
    gameState.allies,
    gameState.enemies,
    playerRole,
    language,
  ]);

  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

  return (
    <div className="min-h-screen flex flex-col relative selection:bg-[#c89b3c] selection:text-[#010a13]">
      {showInstallPrompt && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-2xl border border-[#c89b3c]/40 bg-[#091428] shadow-2xl p-5 animate-in fade-in zoom-in-95 duration-300">
            <h3 className="text-[#f0e6d2] font-black text-lg uppercase tracking-tight mb-2">{t.installPromptTitle}</h3>
            <p className="text-[#a09b8c] text-sm mb-3">{t.installPromptBody}</p>
            {isIOS && !deferredInstallPrompt && (
              <p className="text-[#c89b3c] text-xs mb-4 font-medium">{t.installPromptIOS}</p>
            )}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleInstallDismiss}
                className="flex-1 py-2.5 text-xs font-bold uppercase tracking-widest rounded-lg border border-[#c89b3c]/30 text-[#a09b8c] hover:bg-[#1e2328] transition-colors"
              >
                {t.installPromptDismiss}
              </button>
              <button
                type="button"
                onClick={handleInstallClick}
                className="flex-1 py-2.5 text-xs font-black uppercase tracking-widest rounded-lg bg-gradient-to-b from-[#c89b3c] to-[#785a28] text-[#010a13] hover:from-[#f0e6d2] hover:to-[#c89b3c] transition-all shadow-lg"
              >
                {t.installPromptButton}
              </button>
            </div>
          </div>
        </div>
      )}

      <div 
        className="fixed inset-0 z-[-1] opacity-30 blur-md transition-all duration-700"
        style={{ 
          backgroundImage: gameState.enemies.length > 0 
            ? `url(${getSplashImageUrl(gameState.enemies[0])})` 
            : 'url(https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Aatrox_0.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center'
        }}
      />
      <div className="fixed inset-0 z-[-1] bg-gradient-to-b from-[#010a13]/90 via-[#010a13]/80 to-[#010a13]" />

      <header className="px-6 py-4 flex items-center justify-between border-b border-[#c89b3c]/20 bg-[#091428]/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-gradient-to-br from-[#c89b3c] to-[#785a28] rounded flex items-center justify-center transform rotate-45 shadow-[0_0_20px_rgba(200,155,60,0.5)] border border-[#f0e6d2]/30">
            <span className="transform -rotate-45 text-[#010a13] font-black text-xl">N</span>
          </div>
          <div className="hidden sm:block">
            <h1 className="text-xl font-bold tracking-tighter text-[#f0e6d2] leading-none">{t.appTitle}</h1>
            <p className="text-[10px] text-[#c89b3c] tracking-[0.2em] uppercase font-bold mt-1 opacity-80">{t.appSubtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-black/40 px-3 py-1.5 rounded-full border border-[#c89b3c]/20">
             <div className={`w-2 h-2 rounded-full ${gameState.clientStatus === 'CONNECTED' ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
             <span className="text-[9px] font-black tracking-widest text-[#f0e6d2] uppercase">
               {gameState.clientStatus === 'CONNECTED' ? t.clientConnected : t.clientSearching}
             </span>
          </div>

          <nav className="flex gap-1 items-center bg-[#1e2328]/60 p-1 rounded-lg border border-[#c89b3c]/20">
            {(['CHAMP_SELECT', 'IN_GAME', 'DASHBOARD'] as AppMode[]).map((m) => {
              const isActive = mode === m;
              const label = m === 'CHAMP_SELECT' ? t.modeChampSelect : m === 'IN_GAME' ? t.modeInGame : t.modeDashboard;
              return (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`text-[10px] font-bold tracking-widest px-3 py-1.5 rounded transition-all duration-300 ${
                    isActive ? 'bg-[#c89b3c] text-[#010a13]' : 'text-[#7e7e7e] hover:text-[#c8aa6e]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex bg-[#1e2328]/80 p-1 rounded border border-[#c89b3c]/30">
            <button onClick={() => setLanguage('PT')} className={`px-2 py-0.5 text-[9px] font-bold rounded ${language === 'PT' ? 'bg-[#c89b3c] text-[#010a13]' : 'text-[#c8aa6e]'}`}>PT</button>
            <button onClick={() => setLanguage('EN')} className={`px-2 py-0.5 text-[9px] font-bold rounded ${language === 'EN' ? 'bg-[#c89b3c] text-[#010a13]' : 'text-[#c8aa6e]'}`}>EN</button>
          </div>
        </div>
      </header>

      <main className="flex-1 p-6 max-w-7xl mx-auto w-full space-y-8 animate-in fade-in duration-500">
        {mode === 'CHAMP_SELECT' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-[#091428]/80 border border-[#c89b3c]/20 p-6 rounded-xl backdrop-blur-md shadow-2xl">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <h2 className="text-[#f0e6d2] font-bold text-lg flex items-center gap-2 uppercase tracking-tighter">
                      {t.matchSetup}
                    </h2>
                    <button 
                      onClick={() => setGameState(prev => ({ ...prev, isSynced: !prev.isSynced }))}
                      className={`px-2 py-1 rounded text-[9px] font-black border transition-all ${
                        gameState.isSynced 
                          ? 'bg-green-500/20 text-green-400 border-green-500/40' 
                          : 'bg-[#1e2328] text-[#7e7e7e] border-[#c89b3c]/20'
                      }`}
                    >
                      {gameState.isSynced ? t.autoSyncOn : t.autoSyncOff}
                    </button>
                  </div>
                  <button onClick={clearSelection} className="text-[10px] text-[#c89b3c] hover:text-[#f0e6d2] uppercase tracking-widest font-bold transition-colors">{t.resetDraft}</button>
                </div>
                
                <div className="space-y-4">
                  <div className="relative group">
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder={t.searchPlaceholder}
                      className="w-full bg-[#010a13]/80 border border-[#c89b3c]/30 rounded-lg py-2 px-10 text-sm text-[#f0e6d2] placeholder-[#7e7e7e] focus:outline-none focus:border-[#c89b3c] transition-all"
                    />
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[#c89b3c]/60">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                    </div>
                    {searchTerm && (
                      <button 
                        onClick={() => { setSearchTerm(''); setDebouncedSearchQuery(''); }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7e7e7e] hover:text-[#f0e6d2] transition-colors"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="text-[10px] text-[#7e7e7e] uppercase font-bold tracking-widest mb-2 block">{t.yourRole}</label>
                    <div className="flex gap-2">
                      {['Top', 'Jungle', 'Mid', 'ADC', 'Support'].map(role => (
                        <button 
                          key={role} 
                          onClick={() => setPlayerRole(role)} 
                          className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg border transition-all ${
                            playerRole === role ? 'bg-[#c89b3c] text-[#010a13] border-[#c89b3c]' : 'bg-transparent text-[#c8aa6e] border-[#c89b3c]/30 hover:bg-[#c89b3c]/5'
                          }`}
                        >
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-[#0d1520] border border-[#c89b3c]/30 rounded-lg p-3">
                    <h4 className="text-[10px] text-[#c89b3c] font-black uppercase tracking-widest mb-2 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 bg-[#c89b3c] rounded-full"></span>
                      {t.poolForRole} {playerRole}
                    </h4>
                    <p className="text-[#a09b8c] text-[11px] mb-2">
                      {poolForRole.length} {t.poolCount}. {t.analyzeFromPool}
                    </p>
                    {poolForRole.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto custom-scrollbar">
                        {poolForRole.slice(0, 24).map((c) => (
                          <img
                            key={c.id}
                            src={getChampionImageUrl(c.id)}
                            className="w-8 h-8 rounded border border-[#c89b3c]/30 hover:border-[#c89b3c] transition-colors"
                            alt={c.name}
                            title={c.name}
                          />
                        ))}
                        {poolForRole.length > 24 && (
                          <span className="text-[10px] text-[#7e7e7e] self-center">+{poolForRole.length - 24}</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="bg-[#091428]/80 border border-red-500/40 rounded-lg p-4 backdrop-blur-md">
                    <h3 className="text-red-400 font-bold mb-3 uppercase tracking-widest text-sm">
                      {t.bannedChamps} ({gameState.banned.length}/10)
                    </h3>
                    {gameState.banned.length === 0 ? (
                      <p className="text-[10px] text-[#7e7e7e] uppercase tracking-wider">{t.bansEmpty}</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-[10px] text-green-400 font-black uppercase tracking-widest mb-1.5">{t.bansOurs}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {gameState.banned
                              .filter((b) => b.note !== 'Ban inimigo')
                              .map((ban) => {
                                const champ = champions[ban.id];
                                return (
                                  <div key={ban.id} className="flex items-center gap-1.5 bg-[#1e2328]/60 px-2 py-1 rounded border border-green-500/40">
                                    <img src={getChampionImageUrl(ban.id)} className="w-7 h-7 rounded border border-green-500/40" alt={ban.id} />
                                    <span className="text-[10px] font-bold text-[#f0e6d2]">{champ?.name ?? ban.id}</span>
                                  </div>
                                );
                              })}
                            {gameState.banned.filter((b) => b.note !== 'Ban inimigo').length === 0 && (
                              <span className="text-[10px] text-[#7e7e7e]">—</span>
                            )}
                          </div>
                        </div>
                        <div>
                          <p className="text-[10px] text-red-400 font-black uppercase tracking-widest mb-1.5">{t.bansEnemies}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {gameState.banned
                              .filter((b) => b.note === 'Ban inimigo')
                              .map((ban) => {
                                const champ = champions[ban.id];
                                return (
                                  <div key={ban.id} className="flex items-center gap-1.5 bg-[#1e2328]/60 px-2 py-1 rounded border border-red-500/40">
                                    <img src={getChampionImageUrl(ban.id)} className="w-7 h-7 rounded border border-red-500/40" alt={ban.id} />
                                    <span className="text-[10px] font-bold text-[#f0e6d2]">{champ?.name ?? ban.id}</span>
                                  </div>
                                );
                              })}
                            {gameState.banned.filter((b) => b.note === 'Ban inimigo').length === 0 && (
                              <span className="text-[10px] text-[#7e7e7e">—</span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                    {gameState.banned.length < 10 && (
                      <details className="mt-3 group">
                        <summary className="text-[10px] text-[#c89b3c] font-bold uppercase tracking-widest cursor-pointer list-none flex items-center gap-1">
                          <span className="group-open:rotate-90 transition-transform">▶</span> {t.addBan}
                        </summary>
                        <div className="mt-2">
                          <ChampionGrid
                            label=""
                            champions={filteredChampList}
                            onSelect={handleToggleBanned}
                            selectedIds={bannedIds}
                            disabledIds={[...gameState.enemies, ...gameState.allies]}
                            variant="danger"
                          />
                        </div>
                      </details>
                    )}
                  </div>

                  <div className="grid grid-cols-[1fr_auto_1fr] gap-4 items-start">
                    {/* TIME ALIADO — 5 slots em 3+2 */}
                    <div className="space-y-3">
                      <p className="text-[10px] text-green-400 font-black uppercase tracking-widest">{t.allyTeam} ({gameState.allies.length}/4)</p>
                      <div className="flex gap-2">
                        <div className="flex flex-col gap-2 flex-1">
                          {[0, 1, 2].map((i) => {
                            const id = gameState.allies[i];
                            const champ = id ? champions[id] : null;
                            return (
                              <div
                                key={i}
                                className="min-h-[44px] rounded-lg border border-green-500/40 bg-[#1e2328]/60 flex items-center gap-2 px-2 py-1.5"
                              >
                                {id ? (
                                  <>
                                    <img src={getChampionImageUrl(id)} className="w-8 h-8 rounded border border-green-500/40 shrink-0" alt={id} />
                                    <span className="text-[11px] font-bold text-[#f0e6d2] truncate">{champ?.name ?? id}</span>
                                  </>
                                ) : (
                                  <span className="text-[10px] text-[#5a5a5a] italic">—</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex flex-col gap-2 flex-1">
                          {[3, 4].map((i) => {
                            const id = gameState.allies[i];
                            const champ = id ? champions[id] : null;
                            return (
                              <div
                                key={i}
                                className="min-h-[44px] rounded-lg border border-green-500/40 bg-[#1e2328]/60 flex items-center gap-2 px-2 py-1.5"
                              >
                                {id ? (
                                  <>
                                    <img src={getChampionImageUrl(id)} className="w-8 h-8 rounded border border-green-500/40 shrink-0" alt={id} />
                                    <span className="text-[11px] font-bold text-[#f0e6d2] truncate">{champ?.name ?? id}</span>
                                  </>
                                ) : (
                                  <span className="text-[10px] text-[#5a5a5a] italic">—</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-center self-stretch min-h-[180px]">
                      <span className="text-2xl font-black text-[#c89b3c] tracking-wider">VS</span>
                    </div>

                    {/* TIME INIMIGO — 5 slots em 3+2 */}
                    <div className="space-y-3">
                      <p className="text-[10px] text-red-400 font-black uppercase tracking-widest">{t.enemyTeam} ({gameState.enemies.length}/5)</p>
                      <div className="flex gap-2">
                        <div className="flex flex-col gap-2 flex-1">
                          {[0, 1, 2].map((i) => {
                            const id = gameState.enemies[i];
                            const champ = id ? champions[id] : null;
                            return (
                              <div
                                key={i}
                                className="min-h-[44px] rounded-lg border border-red-500/40 bg-[#1e2328]/60 flex items-center gap-2 px-2 py-1.5"
                              >
                                {id ? (
                                  <>
                                    <img src={getChampionImageUrl(id)} className="w-8 h-8 rounded border border-red-500/40 shrink-0" alt={id} />
                                    <span className="text-[11px] font-bold text-[#f0e6d2] truncate">{champ?.name ?? id}</span>
                                  </>
                                ) : (
                                  <span className="text-[10px] text-[#5a5a5a] italic">—</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex flex-col gap-2 flex-1">
                          {[3, 4].map((i) => {
                            const id = gameState.enemies[i];
                            const champ = id ? champions[id] : null;
                            return (
                              <div
                                key={i}
                                className="min-h-[44px] rounded-lg border border-red-500/40 bg-[#1e2328]/60 flex items-center gap-2 px-2 py-1.5"
                              >
                                {id ? (
                                  <>
                                    <img src={getChampionImageUrl(id)} className="w-8 h-8 rounded border border-red-500/40 shrink-0" alt={id} />
                                    <span className="text-[11px] font-bold text-[#f0e6d2] truncate">{champ?.name ?? id}</span>
                                  </>
                                ) : (
                                  <span className="text-[10px] text-[#5a5a5a] italic">—</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setTeamGridMode('ally')}
                        className={`flex-1 py-2 text-[11px] font-bold uppercase tracking-widest rounded-lg border transition-colors ${
                          teamGridMode === 'ally'
                            ? 'bg-green-500/20 border-green-500/60 text-green-400'
                            : 'bg-[#1e2328]/60 border-[#c89b3c]/30 text-[#7e7e7e] hover:border-green-500/40'
                        }`}
                      >
                        {t.teamPickAlly}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTeamGridMode('enemy')}
                        className={`flex-1 py-2 text-[11px] font-bold uppercase tracking-widest rounded-lg border transition-colors ${
                          teamGridMode === 'enemy'
                            ? 'bg-red-500/20 border-red-500/60 text-red-400'
                            : 'bg-[#1e2328]/60 border-[#c89b3c]/30 text-[#7e7e7e] hover:border-red-500/40'
                        }`}
                      >
                        {t.teamPickEnemy}
                      </button>
                    </div>
                    <ChampionGrid
                      label=""
                      champions={filteredChampList}
                      onSelect={teamGridMode === 'ally' ? handleToggleAlly : handleToggleEnemy}
                      selectedIds={teamGridMode === 'ally' ? gameState.allies : gameState.enemies}
                      disabledIds={teamGridMode === 'ally' ? [...gameState.enemies, ...bannedIds] : [...gameState.allies, ...bannedIds]}
                      variant={teamGridMode === 'ally' ? 'default' : 'danger'}
                    />
                  </div>

                  {analysisError && (
                    <p className="text-amber-400/90 text-xs mt-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30">
                      {analysisError}
                    </p>
                  )}

                  <button
                    onClick={handleRequestAnalysis}
                    disabled={poolForRole.length === 0 || loadingAnalysis}
                    className={`w-full py-4 mt-2 font-black tracking-[0.25em] rounded-lg uppercase transition-all shadow-xl ${
                      poolForRole.length === 0 || loadingAnalysis 
                        ? 'bg-[#1e2328] text-[#7e7e7e] cursor-not-allowed' 
                        : 'bg-gradient-to-b from-[#c89b3c] to-[#785a28] text-[#010a13] hover:from-[#f0e6d2] hover:to-[#c89b3c] shadow-[0_0_30px_rgba(200,155,60,0.4)]'
                    }`}
                  >
                    {loadingAnalysis ? t.processing : t.getInsights}
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="bg-[#091428]/60 border border-[#c89b3c]/20 p-8 rounded-xl backdrop-blur-md h-full min-h-[600px] shadow-2xl overflow-y-auto">
                <StrategicAdvisor analysis={analysis} loading={loadingAnalysis} availableChampions={champions} language={language} />
              </div>
            </div>
          </div>
        )}

        {mode === 'IN_GAME' && (
          <div className="space-y-6 animate-in fade-in duration-500">
            {!hudVisible ? (
              <div className="text-center p-12 bg-black/20 rounded-2xl border border-dashed border-[#c89b3c]/20">
                <p className="text-[#c8aa6e] font-bold text-sm uppercase tracking-widest mb-2">{t.hudPressEndToShow}</p>
                <p className="text-[10px] text-[#7e7e7e] uppercase tracking-[0.2em]">{t.waitingClient}</p>
              </div>
            ) : (
              <>
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              {/* Objective Timers */}
              <div className="bg-[#091428]/80 border border-[#c89b3c]/20 p-6 rounded-xl backdrop-blur-md">
                 <h3 className="text-[#c89b3c] font-black text-xs uppercase tracking-widest mb-4 flex items-center gap-2">
                   <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                   {t.objectiveTimers}
                 </h3>
                 <div className="space-y-4">
                   <div className="flex justify-between items-center bg-black/40 p-3 rounded border-l-2 border-amber-500">
                      <span className="text-[11px] font-bold text-[#f0e6d2]">Dragon (Infernal)</span>
                      <span className="text-sm font-black text-amber-500">2:45</span>
                   </div>
                   <div className="flex justify-between items-center bg-black/40 p-3 rounded border-l-2 border-purple-500">
                      <span className="text-[11px] font-bold text-[#f0e6d2]">Baron Nashor</span>
                      <span className="text-sm font-black text-purple-500">20:00</span>
                   </div>
                   <div className="flex justify-between items-center bg-black/40 p-3 rounded border-l-2 border-red-500">
                      <span className="text-[11px] font-bold text-[#f0e6d2]">Enemy Red Buff</span>
                      <span className="text-sm font-black text-red-500">0:45</span>
                   </div>
                 </div>
              </div>

              {/* Build Adaptativa Live */}
              <div className="lg:col-span-2 bg-[#091428]/80 border border-[#c89b3c]/20 p-6 rounded-xl backdrop-blur-md">
                 <h3 className="text-[#c89b3c] font-black text-xs uppercase tracking-widest mb-4">{t.currentBuild}</h3>
                 <div className="flex items-center gap-4 overflow-x-auto pb-2">
                   {['3006', '6672', '3031', '3046', '3026'].map((id, i) => (
                     <div key={i} className={`flex-shrink-0 relative ${i > 2 ? 'opacity-40 grayscale' : ''}`}>
                       <img src={getItemImageUrl(id)} className="w-12 h-12 rounded border border-[#c89b3c]/40" alt="item" />
                       <div className="absolute -bottom-1 -right-1 bg-[#c89b3c] text-[#010a13] text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                         {i+1}
                       </div>
                     </div>
                   ))}
                 </div>
                 <div className="mt-6 p-4 bg-[#c89b3c]/5 border border-[#c89b3c]/20 rounded-lg">
                    <p className="text-[#f0e6d2] text-[11px] leading-relaxed italic">
                      "A equipe inimiga está acumulando armadura. Finalize as <strong>Lembranças do Lorde Dominik</strong> antes de começar o quarto item."
                    </p>
                 </div>
              </div>

              {/* Enemy Summoners */}
              <div className="bg-[#091428]/80 border border-[#c89b3c]/20 p-6 rounded-xl backdrop-blur-md">
                 <h3 className="text-[#c89b3c] font-black text-xs uppercase tracking-widest mb-4">{t.enemySummoners}</h3>
                 <div className="space-y-2">
                   {['Flash', 'Ignite', 'Heal'].map((s, i) => (
                     <button key={i} className="w-full flex justify-between items-center bg-[#1e2328] p-2 rounded hover:bg-[#c89b3c]/10 transition-colors border border-transparent hover:border-[#c89b3c]/30">
                       <span className="text-[10px] font-bold">{s} (Mid)</span>
                       <span className="text-[10px] text-green-400 font-black">PRONTO</span>
                     </button>
                   ))}
                   <button className="w-full flex justify-between items-center bg-[#1e2328] p-2 rounded opacity-50 border border-[#c89b3c]/20">
                     <span className="text-[10px] font-bold">Flash (ADC)</span>
                     <span className="text-[10px] text-red-500 font-black">2:14</span>
                   </button>
                 </div>
              </div>
            </div>

                <div className="text-center py-4 bg-black/10 rounded-xl border border-[#c89b3c]/10">
                  <p className="text-[10px] text-[#7e7e7e] uppercase tracking-[0.2em]">{t.hudPressEndToHide}</p>
                </div>
              </>
            )}

            {analysis && (
              <div className="bg-[#091428]/80 border border-[#c89b3c]/20 p-6 rounded-xl backdrop-blur-md shadow-2xl overflow-y-auto max-h-[70vh]">
                <StrategicAdvisor analysis={analysis} loading={false} availableChampions={champions} language={language} />
              </div>
            )}
          </div>
        )}

        {mode === 'DASHBOARD' && (
          <div className="space-y-8 animate-in fade-in duration-500">
             <div className="flex flex-col md:flex-row gap-8 items-center justify-between bg-gradient-to-br from-[#1e2328] to-[#091428] p-10 rounded-2xl border border-[#c89b3c]/40 shadow-2xl">
                <div className="space-y-3">
                  <h2 className="text-3xl font-black text-[#f0e6d2] tracking-tighter">{t.statsTitle}</h2>
                  <p className="text-[#a09b8c] font-medium">
                    {t.connectedAcc}:{' '}
                    <span className="text-[#c89b3c] font-black italic">
                      {summoner
                        ? summoner.displayName ?? (summoner.gameName && summoner.tagLine ? `${summoner.gameName}#${summoner.tagLine}` : summoner.gameName ?? '—')
                        : gameState.clientStatus === 'CONNECTED'
                          ? '…'
                          : t.clientSearching}
                    </span>
                  </p>
                  {gameState.clientStatus === 'CONNECTED' && !summoner && (
                    <p className="text-[10px] text-amber-400/90 mt-1">{t.profileRestartProxy}</p>
                  )}
                </div>
                <div className="flex gap-8">
                  <div className="text-center px-8 border-r border-[#c89b3c]/20">
                    <div className="text-4xl font-black text-[#f0e6d2]">68%</div>
                    <div className="text-[10px] text-[#c89b3c] font-black uppercase tracking-[0.2em]">{t.winRate}</div>
                  </div>
                  <div className="text-center px-8">
                    <div className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-b from-[#f0e6d2] to-[#c89b3c]">GOLD I</div>
                    <div className="text-[10px] text-[#c89b3c] font-black uppercase tracking-[0.2em]">{t.rank}</div>
                  </div>
                </div>
             </div>
             
             <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-[#091428]/80 p-6 rounded-xl border border-[#c89b3c]/20 h-80 overflow-y-auto custom-scrollbar">
                   <h3 className="text-[#f0e6d2] font-black text-lg mb-6 flex items-center gap-2 uppercase">
                     <span className="w-1 h-5 bg-[#c89b3c]"></span> Performance de Campeão
                   </h3>
                   <div className="space-y-4">
                      {allChampList.slice(0, 8).map((c, i) => (
                        <div key={i} className="flex items-center justify-between p-3 bg-black/40 rounded border border-[#c89b3c]/10 hover:border-[#c89b3c]/40 transition-all cursor-pointer">
                          <div className="flex items-center gap-4">
                            <img src={getChampionImageUrl(c.id)} className="w-10 h-10 rounded-lg" alt={c.name} />
                            <div>
                               <div className="text-sm font-bold">{c.name}</div>
                               <div className="text-[9px] text-[#7e7e7e] uppercase font-black">{c.title}</div>
                            </div>
                          </div>
                          <div className="text-right">
                             <div className="text-xs font-black text-green-400">85% WR</div>
                             <div className="text-[9px] text-[#7e7e7e]">24 PARTIDAS</div>
                          </div>
                        </div>
                      ))}
                   </div>
                </div>

                <div className="bg-[#091428]/80 p-6 rounded-xl border border-[#c89b3c]/20">
                   <h3 className="text-[#f0e6d2] font-black text-lg mb-6 flex items-center gap-2 uppercase">
                     <span className="w-1 h-5 bg-[#c89b3c]"></span> Histórico de Partidas
                   </h3>
                   <div className="space-y-3">
                      {[1, 0, 1, 1, 1].map((win, i) => (
                        <div key={i} className={`p-4 rounded border-l-4 ${win ? 'bg-blue-900/10 border-blue-500' : 'bg-red-900/10 border-red-500'}`}>
                           <div className="flex justify-between items-center">
                              <span className={`text-[10px] font-black ${win ? 'text-blue-400' : 'text-red-400'}`}>{win ? 'VITÓRIA' : 'DERROTA'}</span>
                              <span className="text-[9px] text-[#7e7e7e]">HÁ 2 HORAS</span>
                           </div>
                           <div className="text-sm font-bold mt-1">12 / 2 / 8 <span className="text-[10px] font-normal text-[#7e7e7e] ml-2">KDA</span></div>
                        </div>
                      ))}
                   </div>
                </div>
             </div>
          </div>
        )}
      </main>

      <footer className="p-8 bg-[#010a13] border-t border-[#c89b3c]/20 text-center opacity-60">
        <p className="text-[10px] text-[#7e7e7e] uppercase tracking-widest font-bold">
          Nexus Insight isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games.
        </p>
      </footer>
    </div>
  );
};

export default App;
