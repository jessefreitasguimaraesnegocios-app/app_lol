
import React from 'react';
import { AnalysisResponse, Champion, Language, translations } from '../types';
import { getChampionImageUrl, getItemImageUrl } from '../services/apiService';

interface Props {
  analysis: AnalysisResponse | null;
  loading: boolean;
  availableChampions: Record<string, Champion>;
  language: Language;
}

export const StrategicAdvisor: React.FC<Props> = ({ analysis, loading, availableChampions, language }) => {
  const t = translations[language];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 bg-[#091428] border border-[#c89b3c]/20 rounded-lg animate-pulse">
        <div className="w-12 h-12 border-4 border-t-[#c89b3c] border-r-transparent border-b-[#c89b3c] border-l-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-[#c8aa6e] font-medium tracking-wide">{t.analyzing}</p>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="p-8 text-center bg-[#091428] border border-[#c89b3c]/20 rounded-lg">
        <p className="text-[#7e7e7e]">{t.enterTeam}</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Suggestions Section */}
      <section>
        <h4 className="text-white font-bold mb-4 flex items-center gap-2">
          <span className="w-2 h-2 bg-[#c89b3c] rounded-full"></span>
          {t.recommendedPicks}
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {analysis.suggestions.map((s, idx) => {
            const champ = availableChampions[s.championId] || { name: s.championId, title: 'Unknown' };
            return (
              <div key={idx} className="bg-gradient-to-br from-[#1e2328] to-[#091428] border border-[#c89b3c]/40 p-4 rounded-lg flex gap-4 hover:border-[#c89b3c] transition-colors group cursor-default shadow-lg">
                <img 
                  src={getChampionImageUrl(s.championId)} 
                  className="w-16 h-16 rounded border border-[#c89b3c]/30 group-hover:border-[#c89b3c] transition-colors" 
                  alt={s.championId}
                  onError={(e) => (e.currentTarget.src = 'https://via.placeholder.com/64?text=?')}
                />
                <div className="flex-1">
                  <div className="flex justify-between items-start">
                    <h5 className="text-[#f0e6d2] font-bold text-lg">{champ.name}</h5>
                    <span className="text-xs bg-green-900/40 text-green-400 px-2 py-0.5 rounded border border-green-500/30 font-bold">
                      +{s.winRateBoost}
                    </span>
                  </div>
                  <p className="text-[#a09b8c] text-xs mt-1 leading-relaxed line-clamp-2">{s.reason}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Tactical Breakdown Section */}
      <section>
        <h4 className="text-white font-bold mb-4 flex items-center gap-2">
          <span className="w-2 h-2 bg-[#c89b3c] rounded-full"></span>
          {t.tacticalBreakdown}
        </h4>
        <div className="space-y-3">
          {analysis.detailedMatchups.map((m, idx) => {
            const enemy = availableChampions[m.enemyId] || { name: m.enemyId };
            const counter = availableChampions[m.counteredById] || { name: m.counteredById };
            const threatColors = {
              High: 'text-red-400 border-red-500/30',
              Moderate: 'text-amber-400 border-amber-500/30',
              Low: 'text-green-400 border-green-500/30'
            };

            return (
              <div key={idx} className="bg-[#1e2328]/60 border border-[#c89b3c]/20 rounded-xl p-4 flex flex-col md:flex-row gap-4 items-center">
                <div className="flex items-center gap-3 min-w-[140px]">
                  <img src={getChampionImageUrl(m.enemyId)} className="w-10 h-10 rounded border border-red-500/30" alt={m.enemyId} />
                  <div>
                    <div className="text-[10px] text-red-400 font-bold uppercase tracking-widest">{t.enemy}</div>
                    <div className="text-sm font-black text-white">{enemy.name}</div>
                  </div>
                </div>

                <div className="hidden md:block text-[#c89b3c] opacity-50">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                  </svg>
                </div>

                <div className="flex items-center gap-3 min-w-[140px]">
                  <img src={getChampionImageUrl(m.counteredById)} className="w-10 h-10 rounded border border-green-500/30" alt={m.counteredById} />
                  <div>
                    <div className="text-[10px] text-green-400 font-bold uppercase tracking-widest">{t.counteredBy}</div>
                    <div className="text-sm font-black text-white">{counter.name}</div>
                  </div>
                </div>

                <div className="flex-1 text-[#a09b8c] text-xs leading-relaxed border-l border-[#c89b3c]/10 pl-4">
                  {m.explanation}
                </div>

                <div className={`px-3 py-1 rounded border text-[10px] font-black uppercase tracking-tighter ${threatColors[m.threatLevel]}`}>
                  {m.threatLevel}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Itemization Path */}
      <section>
        <h4 className="text-white font-bold mb-4 flex items-center gap-2">
          <span className="w-2 h-2 bg-[#c89b3c] rounded-full"></span>
          {t.itemizationGuide}
        </h4>
        <div className="flex flex-wrap gap-4">
          {analysis.itemBuild.map((item, idx) => {
            const isNumericId = /^\d+$/.test(item.id);
            return (
              <div key={idx} className="flex-1 min-w-[200px] bg-[#1e2328]/80 border border-[#463714] p-3 rounded hover:bg-[#1e2328] transition-all relative group flex gap-3 items-center shadow-inner">
                {isNumericId ? (
                  <img 
                    src={getItemImageUrl(item.id)} 
                    className="w-10 h-10 rounded border border-[#c89b3c]/20" 
                    alt={item.name}
                    onError={(e) => (e.currentTarget.style.display = 'none')}
                  />
                ) : (
                  <div className="w-10 h-10 bg-[#091428] rounded border border-[#c89b3c]/20 flex items-center justify-center text-[10px] text-[#c89b3c] font-bold">
                    ITEM
                  </div>
                )}
                <div className="flex-1 overflow-hidden">
                  <div className="text-[#c8aa6e] font-bold text-sm truncate">{item.name}</div>
                  <p className="text-[#7e7e7e] text-[10px] uppercase tracking-tighter truncate">{item.purpose}</p>
                </div>
                {idx < analysis.itemBuild.length - 1 && (
                  <div className="hidden lg:block absolute -right-4 top-1/2 -translate-y-1/2 text-[#c89b3c] z-10 pointer-events-none">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
      
      {/* General Intel */}
      <section className="bg-[#091428]/50 border-l-4 border-[#c89b3c] p-4 rounded-r-lg shadow-md">
        <h4 className="text-[#c89b3c] font-bold text-sm uppercase tracking-widest mb-2">{t.strategyIntel}</h4>
        <p className="text-[#f0e6d2] text-sm leading-relaxed whitespace-pre-wrap">{analysis.counterNotes}</p>
      </section>
    </div>
  );
};
