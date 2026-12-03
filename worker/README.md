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

Defina VUE_APP_UTILITY_API_URL com a URL base do Worker antes de npm.cmd run build (GitHub Pages: futura variável de build, sem segredo). Com essa URL a aba lê o ranking ao abrir e avisa se estiver vazio/expirado. Sem essa configuração a prévia mantém o piloto original. Nenhum deploy do front é feito por estes comandos.

## Duelo

O histórico do Stats Deck funciona no Pages. Os agregados da Leetify por dupla são calculados em uma coleta local e não são enviados ao Worker público nem salvos no Git. Use scripts/preview-ranking-worker.mjs para a prévia com o cache por dupla. A configuração real do KV fica apenas no seu computador.
