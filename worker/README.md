# Ranking compartilhado

O Worker oferece leitura pública de um ranking temporário em /ranking. A leitura nunca chama a Leetify; só o script executado manualmente faz isso. O KV guarda somente um recorte agregado, sem credenciais, IDs de Steam ou respostas brutas. A validade começa no início da coleta e é limitada a 8 horas. Sem cron.

## Primeiro deploy (Cloudflare pessoal)

Na pasta raiz do Stats Deck, com Node instalado:

1. `npx.cmd wrangler@4 login` e escolha a conta pessoal. Não conecte o GitHub.
2. Copie o exemplo com `Copy-Item worker/wrangler.example.jsonc worker/wrangler.jsonc`. Depois rode: `npx.cmd wrangler@4 kv namespace create stats-deck-ranking --config worker/wrangler.jsonc`.
3. Coloque o ID retornado no `worker/wrangler.jsonc`, no binding RANKING, substituindo os zeros.
4. `npx.cmd wrangler@4 deploy --config worker/wrangler.jsonc`.
5. `npx.cmd wrangler@4 secret put RANKING_WRITE_TOKEN --config worker/wrangler.jsonc`. No prompt, use um segredo aleatório de pelo menos 32 caracteres, guardado em um gerenciador de senhas. Nunca use variável VUE_APP_ para o segredo.

A URL do Worker será exibida pelo deploy. Antes de carregar dados, verifique se GET /ranking retorna {"state":"expired"}. Qualquer pessoa com a URL poderá ler o ranking enquanto estiver válido. Se precisar restringir aos amigos, adicione login antes de carregar dados reais.

## Atualizar

Defina RANKING_API_URL (URL base do Worker) e RANKING_WRITE_TOKEN no ambiente do terminal. Não grave o segredo no repo ou em um comando que fique no histórico. Execute:

    node scripts/update-utility-ranking.mjs --confirm-public-ranking

O script aguarda quando a Leetify limita consultas. Envie somente quando quiser renovar o cache. O token de atualização nunca vai ao navegador.

## Frontend

Em Settings → Secrets and variables → Actions → Variables, crie `VUE_APP_UTILITY_API_URL` com a URL base HTTPS do Worker, sem `/ranking`. É uma URL pública, não um segredo. O workflow GitHub Pages exige essa variável. Após o merge, rode o workflow manualmente na main. O botão do piloto só funciona na prévia local sem Worker.

## Duelo

O histórico básico funciona sem cache. Para liberar o Duelo avançado no Pages, configure `"vars": { "PUBLIC_DUEL_AGGREGATES": true }` no `worker/wrangler.jsonc` local e faça o deploy do Worker. A flag fica desativada por padrão. Com ela ligada, qualquer pessoa com a URL pode ler os agregados ainda válidos: CORS não é autenticação.

Para atualizar Rankings e Duelo na mesma coleta do Especial (janeiro a novembro de 2026), após o deploy do Worker e com RANKING_API_URL e RANKING_WRITE_TOKEN no ambiente:

    node scripts/update-utility-ranking.mjs --confirm-public-ranking --jan-nov-2026 --include-duels

A coleta só começa se o Worker aceitar agregados. Não publica respostas brutas, Steam IDs, token nem a configuração local de jogador. Sem cache válido, a interface avisa e não recalcula. Não há cron nem dados da Leetify no Git.

Para incluir um convidado aprovado no ranking público, salve no arquivo ignorado `.env.ranking-public.local` da raiz a configuração `RANKING_PUBLIC_TEAMMATE="link-ou-id-da-partida|SteamID64|jogador-de-referencia|apelido"`. O script confirma a identidade e o time no exemplo e só conta partidas do recorte em que o convidado estiver no mesmo time do jogador de referência. O arquivo fica fora do Git; apenas os agregados e o apelido entram no ranking. A configuração da prévia (`RANKING_LOCAL_TEAMMATE`) continua separada.
