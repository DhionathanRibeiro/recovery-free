# Vídeo de instrução do Fenec Recovery

O tutorial em vídeo do app, feito com [Remotion](https://www.remotion.dev) (vídeo escrito em React).

- **`Tutorial`**: 1920×1080, para YouTube, o site e o README.
- **`TutorialVertical`**: 1080×1920, para Reels, TikTok, Shorts e Status.

Os dois usam as mesmas cenas e duram 67 s.

O vídeo usa a **interface real** do app. O script `capturas` fotografa cada tela da demonstração (`docs/demo`, idêntica ao app) e anota onde fica cada botão. Assim o cursor e o zoom acertam o alvo, e o vídeo se atualiza sozinho quando a interface muda.

## Como gerar

Requer Node.js 22+.

```bash
cd ../frontend && npm ci && npm run build:demo   # a demonstração que vai ser fotografada
cd ../video && npm ci
npm run preparar          # capturas das telas + trilha sonora
npm run studio            # abre o editor no navegador, para ver e ajustar
npm run render            # out/fenec-recovery-tutorial.mp4
npm run render:vertical   # out/fenec-recovery-tutorial-vertical.mp4
```

Se já houver um Chromium na máquina, você pode evitar o download de outro: defina `REMOTION_CHROME=/caminho/do/chrome-headless-shell`.

## Como está organizado

```
src/roteiro.ts       o roteiro: quando cada tela aparece, onde o cursor clica, zoom, legendas, sons
src/Tutorial.tsx     as cenas: abertura, regras de ouro, o app em ação, capítulos, confete, encerramento
src/telas.json       posição dos botões em cada tela (gerado por "capturas")
scripts/capturas.mjs fotografa a interface real com o Playwright
scripts/trilha.mts   trilha original sintetizada (pads, pulso, arpejo, cliques e sininhos no tempo do roteiro)
```

- **Desfoque de movimento** (`src/Desfoque.tsx`): cada quadro é a média de 10 instantes com o obturador a 180°, como numa câmera de cinema. Para prévias rápidas, desligue com `--props='{"desfoque":0}'`.
- A raposa é a mesma do app (`frontend/src/fox-rig.ts`): as orelhas dobram de verdade.
- Para mudar um texto ou um tempo, edite `src/roteiro.ts`.
- Rode `npm run trilha` de novo quando mudar tempos: os sons seguem o roteiro.

> Remotion é gratuito para pessoas físicas e empresas pequenas; veja a
> [licença do Remotion](https://www.remotion.dev/license).
