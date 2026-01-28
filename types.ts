
export type Language = 'PT' | 'EN';

/** Tags do Data Dragon que correspondem a cada rota. Usado para filtrar "pool" do jogador. */
export const ROLE_TAGS: Record<string, string[]> = {
  ADC: ['Marksman'],
  Support: ['Support'],
  Mid: ['Mage', 'Assassin'],
  Top: ['Fighter', 'Tank'],
  Jungle: ['Fighter', 'Tank', 'Assassin'],
};

export interface Champion {
  id: string;
  key: string;
  name: string;
  title: string;
  image: {
    full: string;
  };
  tags: string[];
  stats: Record<string, number>;
}

export interface Item {
  id: string;
  name: string;
  description: string;
  plaintext: string;
  gold: {
    total: number;
    base: number;
    sell: number;
    purchasable: boolean;
  };
}

export interface AnalysisResponse {
  suggestions: {
    championId: string;
    reason: string;
    winRateBoost: string;
  }[];
  counterNotes: string;
  itemBuild: {
    name: string;
    id: string;
    purpose: string;
  }[];
  detailedMatchups: {
    enemyId: string;
    counteredById: string;
    explanation: string;
    threatLevel: 'High' | 'Moderate' | 'Low';
  }[];
}

export type AppMode = 'CHAMP_SELECT' | 'IN_GAME' | 'DASHBOARD';

export interface BannedChamp {
  id: string;
  note: string;
}

export interface GameState {
  playerChampion: Champion | null;
  allies: string[];
  enemies: string[];
  banned: BannedChamp[];
  isSynced: boolean;
  clientStatus: 'CONNECTED' | 'SEARCHING' | 'DISCONNECTED';
}

export const translations = {
  PT: {
    appTitle: "NEXUS INSIGHT",
    appSubtitle: "Sobreposição Estratégica",
    modeChampSelect: "SELEÇÃO",
    modeInGame: "HUD AO VIVO",
    modeDashboard: "PERFIL",
    matchSetup: "DRAFT EM TEMPO REAL",
    resetDraft: "Limpar Tudo",
    yourRole: "Sua Função",
    enemyTeam: "TIME INIMIGO",
    allyTeam: "TIME ALIADO",
    teamPickAlly: "Aliados",
    teamPickEnemy: "Inimigos",
    enemyTeamSelected: "Time inimigo — selecionados",
    allyTeamSelected: "Time aliado — selecionados",
    bannedChamps: "BANIMENTOS",
    bansOurs: "Nossos bans",
    bansEnemies: "Bans inimigos",
    addBan: "Adicionar ban",
    bansEmpty: "Nenhum ban ainda.",
    searchPlaceholder: "Encontrar campeão...",
    banNoteLabel: "Motivo do Ban",
    banNotePlaceholder: "Ex: OP nesta atualização",
    getInsights: "ANALISAR COMPOSIÇÃO",
    processing: "IA PROCESSANDO...",
    aiAnalysis: "Inteligência Tática",
    recommendedPicks: "MELHORES ESCOLHAS PARA VOCÊ",
    strategyIntel: "Estratégia de Vitória",
    itemizationGuide: "BUILD ADAPTATIVA",
    tacticalBreakdown: "ANÁLISE DE CONFRONTOS",
    enemy: "Inimigo",
    counteredBy: "Contra-atacar com",
    threat: "Perigo",
    enterTeam: "O sistema está aguardando a seleção de campeões começar...",
    analyzing: "Nexus Engine calculando probabilidades...",
    statsTitle: "Performance",
    connectedAcc: "Invocador",
    winRate: "Win Rate",
    avgKda: "KDA",
    rank: "Elo",
    clientConnected: "CLIENTE DETECTADO",
    clientSearching: "PROCURANDO LEAGUE OF LEGENDS...",
    autoSyncOn: "SINCRONIZAÇÃO ATIVA",
    autoSyncOff: "MODO MANUAL",
    liveHudTitle: "PAINEL DE COMBATE AO VIVO",
    objectiveTimers: "TIMERS DE OBJETIVOS",
    enemySummoners: "FEITIÇOS INIMIGOS",
    currentBuild: "PROGRESSÃO DE BUILD",
    waitingClient: "O HUD APARECERÁ AUTOMATICAMENTE AO ENTRAR EM SUMMONER'S RIFT",
    hudPressEndToShow: "Pressione [End] para mostrar o HUD",
    hudPressEndToHide: "Pressione [End] para ocultar o HUD",
    yourPool: "Seu pool",
    poolForRole: "Campeões jogáveis em",
    poolCount: "disponíveis para você",
    analyzeFromPool: "Sugestões são só do seu pool; analise a qualquer momento.",
    profileRestartProxy: "Se o nome não aparecer, reinicie o proxy: npm run lcu-proxy",
    quotaExceeded: "Limite diário de análises atingido (20/dia no plano gratuito). Tente em alguns minutos ou amanhã.",
    analysisIncomplete: "Resposta da IA veio incompleta ou inválida. Tente novamente.",
    installPromptTitle: "Instalar Nexus Insight",
    installPromptBody: "Adicione à tela inicial para abrir como app e usar mais rápido.",
    installPromptButton: "Adicionar à tela inicial",
    installPromptDismiss: "Agora não",
    installPromptIOS: "Toque em Compartilhar e depois em \"Adicionar à Tela Inicial\"."
  },
  EN: {
    appTitle: "NEXUS INSIGHT",
    appSubtitle: "Strategic Overlay",
    modeChampSelect: "SELECT",
    modeInGame: "LIVE HUD",
    modeDashboard: "PROFILE",
    matchSetup: "REAL-TIME DRAFT",
    resetDraft: "Clear All",
    yourRole: "Role",
    enemyTeam: "ENEMY TEAM",
    allyTeam: "ALLY TEAM",
    teamPickAlly: "Allies",
    teamPickEnemy: "Enemies",
    enemyTeamSelected: "Enemy team — selected",
    allyTeamSelected: "Ally team — selected",
    bannedChamps: "BANS",
    bansOurs: "Our bans",
    bansEnemies: "Enemy bans",
    addBan: "Add ban",
    bansEmpty: "No bans yet.",
    searchPlaceholder: "Find champion...",
    banNoteLabel: "Ban Reason",
    banNotePlaceholder: "e.g., Meta OP",
    getInsights: "ANALYZE COMP",
    processing: "AI PROCESSING...",
    aiAnalysis: "Tactical Intel",
    recommendedPicks: "BEST PICKS FOR YOU",
    strategyIntel: "Win Strategy",
    itemizationGuide: "ADAPTIVE BUILD",
    tacticalBreakdown: "MATCHUP ANALYSIS",
    enemy: "Enemy",
    counteredBy: "Counter with",
    threat: "Threat",
    enterTeam: "Waiting for champion select to start...",
    analyzing: "Nexus Engine calculating odds...",
    statsTitle: "Performance",
    connectedAcc: "Summoner",
    winRate: "Win Rate",
    avgKda: "KDA",
    rank: "Rank",
    clientConnected: "CLIENT DETECTED",
    clientSearching: "SEARCHING FOR LEAGUE...",
    autoSyncOn: "SYNC ACTIVE",
    autoSyncOff: "MANUAL MODE",
    liveHudTitle: "LIVE COMBAT PANEL",
    objectiveTimers: "OBJECTIVE TIMERS",
    enemySummoners: "ENEMY SUMMONERS",
    currentBuild: "BUILD PROGRESSION",
    waitingClient: "HUD WILL APPEAR AUTOMATICALLY UPON ENTERING SUMMONER'S RIFT",
    hudPressEndToShow: "Press [End] to show HUD",
    hudPressEndToHide: "Press [End] to hide HUD",
    yourPool: "Your pool",
    poolForRole: "Champions playable in",
    poolCount: "available for you",
    analyzeFromPool: "Suggestions are from your pool only; analyze anytime.",
    profileRestartProxy: "If name doesn't load, restart the proxy: npm run lcu-proxy",
    quotaExceeded: "Daily analysis limit reached (20/day on free tier). Try again in a few minutes or tomorrow.",
    analysisIncomplete: "AI response was incomplete or invalid. Try again.",
    installPromptTitle: "Install Nexus Insight",
    installPromptBody: "Add to home screen to open as an app and use it faster.",
    installPromptButton: "Add to Home Screen",
    installPromptDismiss: "Not now",
    installPromptIOS: "Tap Share, then \"Add to Home Screen\"."
  }
};
