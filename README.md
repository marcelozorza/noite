# Linha da noite

App de sono para uso pessoal. Lê a conta Google Health (pulseira Fitbit Air) e mostra fases do sono, batimentos e oxigenação na mesma linha do tempo, com análise de cada despertar e dos cochilos.

- `src/`: código. `analise.js` tem os cálculos e `texto.js` as frases e a exportação, os dois sem dependência de tela.
- `docs/`: versão pronta, servida pelo GitHub Pages.
- `config.js`: ID do cliente OAuth. Não é senha. O Google só aceita o ID vindo do endereço cadastrado.

## Montar e testar

    npm install --no-save sharp
    node --test teste/analise.test.js teste/exporta.test.js
    node construir.mjs && rm -rf docs && cp -r dist/pwa docs

## Privacidade

O app só pede leitura (`googlehealth.sleep.readonly` e `googlehealth.health_metrics_and_measurements.readonly`). As leituras ficam no aparelho. A página só conversa com `health.googleapis.com` e `oauth2.googleapis.com`.

## Limites

Nada aqui é diagnóstico. A busca por ondas nos batimentos segue Hayano e colegas, PLoS One, 2020 (doi 10.1371/journal.pone.0237279), e não foi validada na Fitbit.

Fonte Mona Sans, do GitHub, licença SIL OFL 1.1 (`fonte/LICENCA-Mona-Sans.txt`).
