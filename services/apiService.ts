
import { Champion, Item, Language } from '../types';

const BASE_URL = 'https://ddragon.leagueoflegends.com/cdn';
const VERSION = '14.1.1';

const getRiotLang = (lang: Language) => lang === 'PT' ? 'pt_BR' : 'en_US';

export const getChampions = async (lang: Language): Promise<Record<string, Champion>> => {
  const riotLang = getRiotLang(lang);
  const response = await fetch(`${BASE_URL}/${VERSION}/data/${riotLang}/champion.json`);
  const data = await response.json();
  return data.data;
};

export const getItems = async (lang: Language): Promise<Record<string, Item>> => {
  const riotLang = getRiotLang(lang);
  const response = await fetch(`${BASE_URL}/${VERSION}/data/${riotLang}/item.json`);
  const data = await response.json();
  return data.data;
};

export const getChampionImageUrl = (id: string) => 
  `${BASE_URL}/${VERSION}/img/champion/${id}.png`;

export const getItemImageUrl = (id: string) => 
  `${BASE_URL}/${VERSION}/img/item/${id}.png`;

export const getSplashImageUrl = (id: string) =>
  `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${id}_0.jpg`;
