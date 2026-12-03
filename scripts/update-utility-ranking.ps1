param([switch]$ConfirmPublicRanking)

$ErrorActionPreference = 'Stop'
if (!$ConfirmPublicRanking) {
  throw 'O resultado do ranking fica acessível sem login por até 8 horas. Para confirmar, rode novamente com -ConfirmPublicRanking.'
}
$secretPath = Join-Path $env:LOCALAPPDATA 'StatsDeck\ranking-token.dpapi'
if (!(Test-Path -LiteralPath $secretPath)) {
  throw 'Chave local não encontrada neste usuário do Windows.'
}
$secure = ConvertTo-SecureString ([IO.File]::ReadAllText($secretPath).Trim())
$oldToken = $env:RANKING_WRITE_TOKEN
$oldUrl = $env:RANKING_API_URL
try {
  $env:RANKING_WRITE_TOKEN = [Net.NetworkCredential]::new('', $secure).Password
  $env:RANKING_API_URL = 'https://stats-deck-ranking.stats-deck.workers.dev'
  & node (Join-Path $PSScriptRoot 'update-utility-ranking.mjs') --confirm-public-ranking
  if ($LASTEXITCODE -ne 0) { throw 'A atualização não foi confirmada.' }
} finally {
  $secure.Dispose()
  $env:RANKING_WRITE_TOKEN = $oldToken
  $env:RANKING_API_URL = $oldUrl
}
