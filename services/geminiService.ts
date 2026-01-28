import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisResponse, Champion, Language } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function is429(e: unknown): boolean {
  const msg = e && typeof (e as Error).message === 'string' ? (e as Error).message : '';
  const o = e as { status?: number; error?: { code?: number } };
  return o?.status === 429 || o?.error?.code === 429 || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota');
}

function parseRetrySeconds(e: unknown): number {
  const err = e as { message?: string; error?: { message?: string } };
  const msg = [err?.message, err?.error?.message].filter(Boolean).join(' ');
  const m = msg.match(/retry in (\d+(?:\.\d+)?)\s*s/i) || msg.match(/retryDelay["\s:]+(\d+(?:\.\d+)?)s/i);
  if (m) {
    const sec = Math.min(120, Math.max(10, Math.ceil(parseFloat(m[1]))));
    return sec * 1000;
  }
  return 60_000;
}

export const analyzeComposition = async (
  playerRole: string,
  allies: string[],
  enemies: string[],
  availableChampions: Champion[],
  language: Language
): Promise<AnalysisResponse> => {
  const langText = language === 'PT' ? 'Portuguese (Brazil)' : 'English';
  const roster = availableChampions.map((c) => c.id).join(', ');
  const payload = {
    model: 'gemini-2.5-flash',
    contents: `LoL draft. Role: ${playerRole}. Allies: ${allies.join(', ') || '—'}. Enemies: ${enemies.join(', ') || '—'}.
Pool (pick ONLY from here): ${roster}

Reply in JSON. Language: ${langText}. Be very brief.
1) suggestions: top 2 picks from pool (championId, reason, winRateBoost — one short phrase each).
2) counterNotes: 1–2 sentences.
3) itemBuild: max 4 items (name, id as LoL item ID, purpose — one short phrase).
4) detailedMatchups: per enemy, counteredById (ally or suggested ID), explanation one short line, threatLevel High|Moderate|Low.
counteredById and championId must be from pool or ally list.`,
    config: {
      maxOutputTokens: 1024,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          suggestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                championId: { type: Type.STRING },
                reason: { type: Type.STRING },
                winRateBoost: { type: Type.STRING }
              },
              required: ["championId", "reason", "winRateBoost"]
            }
          },
          counterNotes: { type: Type.STRING },
          itemBuild: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                id: { type: Type.STRING, description: "Numerical LoL Item ID" },
                purpose: { type: Type.STRING }
              },
              required: ["name", "id", "purpose"]
            }
          },
          detailedMatchups: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                enemyId: { type: Type.STRING },
                counteredById: { type: Type.STRING },
                explanation: { type: Type.STRING },
                threatLevel: { type: Type.STRING, enum: ["High", "Moderate", "Low"] }
              },
              required: ["enemyId", "counteredById", "explanation", "threatLevel"]
            }
          }
        },
        required: ["suggestions", "counterNotes", "itemBuild", "detailedMatchups"]
      }
    }
  };

  const doRequest = () => ai.models.generateContent(payload);

  function parseResponse(jsonStr: string): ReturnType<typeof JSON.parse> {
    const raw = (jsonStr || "{}").trim();
    try {
      return JSON.parse(raw);
    } catch (parseErr) {
      if (!(parseErr instanceof SyntaxError)) throw parseErr;
      let repaired = raw;
      const unterminated = /Unterminated string|Unexpected end/i.test((parseErr as Error).message);
      if (unterminated && !/[}\]"]\s*$/.test(repaired)) repaired += '"';
      const open = (repaired.match(/[\{\[]/g) || []).length;
      const close = (repaired.match(/[\}\]]/g) || []).length;
      if (open > close) {
        repaired += "]}".repeat(open - close).slice(-(open - close));
      }
      try {
        return JSON.parse(repaired);
      } catch {
        const err = new Error("ANALYSIS_PARSE_ERROR") as Error & { cause?: unknown };
        err.cause = parseErr;
        throw err;
      }
    }
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt <= 1; attempt++) {
    try {
      const response = await doRequest();
      const jsonStr = response.text?.trim() || "{}";
      return parseResponse(jsonStr) as import("../types").AnalysisResponse;
    } catch (e) {
      lastErr = e;
      if (attempt === 0 && is429(e)) {
        const ms = parseRetrySeconds(e);
        await sleep(ms);
        continue;
      }
      throw e;
    }
  }
  throw lastErr;
};
