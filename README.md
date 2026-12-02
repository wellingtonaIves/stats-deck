# Stats Deck

Versão somente de consulta do CS Match: partidas, ranking de kills, KDA, totais e mapas. Abre sem backend e usa um arquivo de estatísticas exportado.

## Rodar localmente
```
npm ci --ignore-scripts
npm run serve
```
Abra http://127.0.0.1:8083/.

## GitHub Pages
No repositório stats-deck, selecione **Settings → Pages → Source → GitHub Actions**. O workflow GitHub Pages só roda manualmente em Actions → GitHub Pages → Run workflow na branch main. Só execute após decidir publicar os dados. O plano da conta precisa permitir Pages para a visibilidade do repositório. Repo privado não restringe, por si só, quem acessa o site publicado.

## Atualizar os dados
Com a API do CS Match rodando localmente, execute:
```
node scripts/export-stats.mjs --confirm-public-data
```
Revise o diff de public/data/stats.json antes de enviar ao GitHub. Os apelidos, datas e estatísticas desse arquivo ficam visíveis a quem acessar o site. Não versionar o banco, credenciais ou arquivos de configuração da API. O importador de partidas continua no CS Match local.

## Detalhes do Premier
Na aba Todos, use Detalhes junto ao placar. A Cache de 07/11/2026 às 01:12 já tem vínculo confirmado. Nas demais, cole um link de partida do Leetify. O painel confere mapa, placar, horário de São Paulo e o grupo antes de mostrar os resultados.
O navegador consulta a API pública do Leetify ao abrir os detalhes. Sem token, sem persistir respostas e sem misturar essas métricas ao stats.json. Clutches não são fornecidos por esse endpoint; use o link para ver no Leetify.