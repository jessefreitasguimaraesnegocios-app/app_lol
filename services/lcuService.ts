/**
 * Serviço de integração com a LCU (League Client API) via proxy local.
 * O backend server/lcu-proxy.cjs precisa estar rodando e o cliente do LoL aberto.
 *
 * Para PWA no celular (Wi‑Fi): faça o build com
 *   VITE_LCU_API_URL=http://<IP_DO_PC>:31337
 * e no PC rode o proxy com LCU_PROXY_HOST=0.0.0.0.
 */
const LCU_API_BASE = import.meta.env.VITE_LCU_API_URL || '';

export interface LCUConnection {
  connected: boolean;
  port?: number;
  error?: string;
}

export interface LCUChampSelectSession {
  localPlayerCellId: number;
  myTeam: Array<{
    cellId: number;
    championId: number;
    championPickIntent: number;
    team: number;
    assignedPosition?: string;
  }>;
  theirTeam: Array<{
    cellId: number;
    championId: number;
    championPickIntent: number;
    team: number;
    assignedPosition?: string;
  }>;
  bans?: {
    myTeamBans: number[];
    theirTeamBans: number[];
    numBans?: number;
  };
  /** Fases do draft: cada subarray = uma rodada de ações (ban/pick). */
  actions?: Array<Array<{
    actorCellId: number;
    championId: number;
    completed: boolean;
    type: 'ban' | 'pick';
  }>>;
  timer?: { phase?: string };
}

export interface LCUGameflowSession {
  phase?: 'None' | 'Lobby' | 'Matchmaking' | 'ReadyCheck' | 'ChampSelect' | 'InProgress' | 'PreEndOfGame' | 'EndOfGame';
  gameData?: { gamePhase?: string };
}

export interface LCUSummoner {
  displayName?: string;
  gameName?: string;
  tagLine?: string;
  summonerLevel?: number;
  profileIconId?: number;
}

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${LCU_API_BASE}${path}`, { mode: 'cors' });
  if (!res.ok) {
    const text = await res.text();
    let err: unknown;
    try {
      err = JSON.parse(text);
    } catch {
      err = text;
    }
    throw new Error(typeof err === 'object' && err !== null && 'error' in err ? String((err as { error: string }).error) : String(err));
  }
  return res.json();
}

export async function getConnection(): Promise<LCUConnection> {
  try {
    const data = await fetchJson<LCUConnection>('/api/lcu/connection');
    return data;
  } catch (e) {
    return { connected: false, error: e instanceof Error ? e.message : 'Proxy unreachable' };
  }
}

export async function getChampSelect(): Promise<LCUChampSelectSession | null> {
  try {
    const data = await fetchJson<LCUChampSelectSession | { error?: string }>('/api/lcu/champ-select');
    if (data && typeof data === 'object' && 'error' in data) return null;
    return data as LCUChampSelectSession;
  } catch {
    return null;
  }
}

export async function getGameflow(): Promise<LCUGameflowSession | null> {
  try {
    const data = await fetchJson<LCUGameflowSession | { error?: string }>('/api/lcu/gameflow');
    if (data && typeof data === 'object' && 'error' in data) return null;
    return data as LCUGameflowSession;
  } catch {
    return null;
  }
}

export async function getSummoner(): Promise<LCUSummoner | null> {
  try {
    const data = await fetchJson<LCUSummoner | null>('/api/lcu/summoner');
    if (!data || (typeof data === 'object' && 'error' in data)) return null;
    return data as LCUSummoner;
  } catch {
    return null;
  }
}

/**
 * Mapa numérico (LCU) -> id do campeão (Data Dragon, ex: "Aatrox").
 * Data Dragon usa champion.key = "266" e champion.id = "Aatrox".
 */
export function buildChampionIdMap(champions: Record<string, { id: string; key: string }>): Record<number, string> {
  const out: Record<number, string> = {};
  for (const c of Object.values(champions)) {
    const k = parseInt(c.key, 10);
    if (!Number.isNaN(k)) out[k] = c.id;
  }
  return out;
}

/**
 * Converte a sessão da LCU em allies, enemies e banned (ids do Data Dragon).
 * Aliados/inimigos: lock ou hover (championId ou championPickIntent).
 * Bans: usa bans.myTeamBans/theirTeamBans e, se vazio, extrai de actions (type=ban, completed).
 */
export function sessionToGameState(
  session: LCUChampSelectSession,
  championIdMap: Record<number, string>
): { allies: string[]; enemies: string[]; banned: { id: string; note: string }[] } {
  const toId = (n: number) => championIdMap[n] ?? String(n);
  const myCellIds = new Set((session.myTeam || []).map((p) => p.cellId));

  const allies: string[] = [];
  const seenA = new Set<string>();
  for (const p of session.myTeam || []) {
    const id = p.championId || p.championPickIntent;
    if (id && id > 0) {
      const sid = toId(id);
      if (!seenA.has(sid)) {
        seenA.add(sid);
        allies.push(sid);
      }
    }
  }

  const enemies: string[] = [];
  const seenE = new Set<string>();
  for (const p of session.theirTeam || []) {
    const id = p.championId || p.championPickIntent;
    if (id && id > 0) {
      const sid = toId(id);
      if (!seenE.has(sid)) {
        seenE.add(sid);
        enemies.push(sid);
      }
    }
  }

  let banned: { id: string; note: string }[] = [];
  const bans = session.bans ?? { myTeamBans: [], theirTeamBans: [] };
  if ((bans.myTeamBans?.length ?? 0) > 0 || (bans.theirTeamBans?.length ?? 0) > 0) {
    const myBans = (bans.myTeamBans || []).map((id) => ({ id: toId(id), note: 'Nosso ban' }));
    const theirBans = (bans.theirTeamBans || []).map((id) => ({ id: toId(id), note: 'Ban inimigo' }));
    banned = [...myBans, ...theirBans];
  } else if (session.actions && session.actions.length > 0) {
    const seenBan = new Set<string>();
    for (const round of session.actions) {
      for (const a of round) {
        if (a.type === 'ban' && a.completed && a.championId && a.championId > 0) {
          const sid = toId(a.championId);
          if (!seenBan.has(sid)) {
            seenBan.add(sid);
            banned.push({
              id: sid,
              note: myCellIds.has(a.actorCellId) ? 'Nosso ban' : 'Ban inimigo',
            });
          }
        }
      }
    }
  }

  return { allies, enemies, banned };
}
