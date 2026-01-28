
import React from 'react';
import { Champion } from '../types';
import { getChampionImageUrl } from '../services/apiService';

interface Props {
  champions: Champion[];
  onSelect: (id: string) => void;
  selectedIds: string[];
  disabledIds?: string[];
  label: string;
  variant?: 'default' | 'danger';
}

export const ChampionGrid: React.FC<Props> = ({ 
  champions, 
  onSelect, 
  selectedIds, 
  disabledIds = [], 
  label,
  variant = 'default'
}) => {
  const borderColor = variant === 'danger' ? 'border-red-500/40' : 'border-[#c89b3c]/30';
  const labelColor = variant === 'danger' ? 'text-red-400' : 'text-[#c89b3c]';

  return (
    <div className={`bg-[#091428]/80 border ${borderColor} rounded-lg p-4 backdrop-blur-md`}>
      {label ? <h3 className={`${labelColor} font-bold mb-3 uppercase tracking-widest text-sm`}>{label}</h3> : null}
      <div className="grid grid-cols-5 md:grid-cols-10 gap-2 max-h-40 overflow-y-auto pr-2">
        {champions.map((champ) => {
          const isSelected = selectedIds.includes(champ.id);
          const isDisabled = disabledIds.includes(champ.id);
          
          return (
            <button
              key={champ.id}
              disabled={isDisabled}
              onClick={() => onSelect(champ.id)}
              className={`relative transition-all duration-200 group ${
                isSelected ? 'ring-2 ring-[#c8aa6e] scale-95' : 'hover:scale-105'
              } ${isDisabled ? 'opacity-20 cursor-not-allowed grayscale' : ''}`}
            >
              <img
                src={getChampionImageUrl(champ.id)}
                alt={champ.name}
                className={`w-full h-auto rounded ${isSelected ? 'opacity-50' : 'grayscale-[20%] group-hover:grayscale-0'}`}
              />
              {isDisabled && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-full h-0.5 bg-red-600/80 rotate-45 absolute" />
                  <div className="w-full h-0.5 bg-red-600/80 -rotate-45 absolute" />
                </div>
              )}
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                <span className="text-[10px] text-white font-bold">{champ.name}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
