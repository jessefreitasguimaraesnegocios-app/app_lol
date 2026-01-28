<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1Zu7LAeDSOBjJKPxvNQWtyNFl-bbFq756

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## PWA (Progressive Web App)

O app é um PWA: após `npm run build`, sirva a pasta `dist` (por exemplo com `npm run preview` ou um servidor estático). No Chrome desktop use **Instalar Nexus Insight**; no celular use **Adicionar à tela inicial**. O service worker atualiza o cache automaticamente (`autoUpdate`).

## Integração com o League of Legends (LCU)

O comando `npm run dev` já **sobe o app e o proxy LCU juntos**. O proxy fica ativo até você fechar o app (Ctrl+C no terminal).

1. **Com o cliente do League of Legends aberto**, rode:
   ```bash
   npm run dev
   ```
   Isso inicia o Vite e o proxy LCU no mesmo processo. Ao dar Ctrl+C, os dois param.

2. No app, o status no canto superior deve ficar **"CLIENTE DETECTADO"** quando o proxy se conectar ao cliente do LoL. A **sincronização** já vem ativa por padrão.

3. Entre em uma partida (fila) e vá até a **seleção de campeões**. Aliados, inimigos e bans serão preenchidos automaticamente.

**Só o frontend (sem proxy):** `npm run dev:vite`

O proxy detecta o cliente pelo **lockfile** em `C:\Riot Games\League of Legends\lockfile` ou pelo processo `LeagueClientUx.exe`.

## Uso no celular via Wi‑Fi (PWA “ao vivo” do PC)

Para usar o app no celular como “segundo monitor” (dados ao vivo do LoL que está rodando no PC):

1. **No PC**  
   - Deixe o LoL e o proxy rodando.  
   - Rode o proxy escutando em todas as interfaces para aceitar conexão da rede:
     - **PowerShell:** `
     m\`
     - **CMD:** `set LCU_PROXY_HOST=0.0.0.0 && node server/lcu-proxy.cjs`  
   - Libere a porta **31337** no firewall do Windows para a rede local.

2. **IP do PC na Wi‑Fi**  
   - No PC, abra `cmd` e rode `ipconfig`; use o IPv4 da sua Wi‑Fi (ex.: `192.168.0.10`).

3. **Build do PWA apontando para o PC**  
   - No build do app para o celular, defina a URL do proxy como o IP do PC (troque `192.168.0.10` pelo IP do seu PC):
     - **PowerShell:** `$env:VITE_LCU_API_URL="http://192.168.0.10:31337"; npm run build`
     - **CMD:** `set VITE_LCU_API_URL=http://192.168.0.10:31337 && npm run build`  
   - Sirva a pasta `dist` (ou use o build do PWA) e acesse/instale no celular pela mesma Wi‑Fi.

4. **Celular**  
   - Conecte o celular na **mesma Wi‑Fi** do PC e abra o PWA. O app no celular usa `VITE_LCU_API_URL` e fala com o proxy no PC; champ select, gameflow e summoner continuam vindo do cliente no PC.
