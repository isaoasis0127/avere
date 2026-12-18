# 在庫値付けシステム（avere-pricing）の「販売中」コインを PAC カタログ取り込み用に書き出す
# 使い方（avere フォルダで）:  powershell -ExecutionPolicy Bypass -File .\scripts\export-pricing-sale.ps1
# 出力: ドキュメント\pac-import\pac-import.json と images\（鑑定番号_obv.jpg / _rev.jpg）
param(
  [string]$PricingDir = "$env:USERPROFILE\Downloads\avere-pricing-v2\avere-pricing",
  [string]$OutDir = "$env:USERPROFILE\Documents\pac-import"
)
# wrangler の警告（標準エラー）で止まらないように Continue にする
$ErrorActionPreference = 'Continue'

$wr = Join-Path $PricingDir 'node_modules\.bin\wrangler.cmd'
if (-not (Test-Path $wr)) { throw "在庫値付けシステムのフォルダが見つかりません: $PricingDir （-PricingDir で指定してください）" }
New-Item -ItemType Directory -Force -Path (Join-Path $OutDir 'images') | Out-Null

Push-Location $PricingDir
try {
  Write-Host '1/3 販売中のコインを D1 から読み込みます…'
  $raw = (& $wr d1 execute avere-pricing --remote --json --command "SELECT key FROM owners WHERE owner='S' ORDER BY key" 2>$null) -join "`n"
  $start = $raw.IndexOf('[')
  if ($start -lt 0) { throw "D1 の読み込みに失敗しました。`n$raw" }
  $res = $raw.Substring($start) | ConvertFrom-Json
  $keys = @($res[0].results | ForEach-Object { $_.key })
  Write-Host "   販売中: $($keys.Count) 枚"

  $all = Get-Content (Join-Path $PricingDir 'public\coins.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  $byKey = @{}
  foreach ($c in $all) {
    $k = if ($c.cert) { [string]$c.cert } else { 'no-' + $c.no }
    $byKey[$k] = $c
  }

  Write-Host '2/3 画像を R2（avere-coin-images）から取得します…（1枚数秒かかります）'
  $out = @()
  $i = 0
  foreach ($k in $keys) {
    $i++
    $c = $byKey[$k]
    if (-not $c) { Write-Host "   [$i/$($keys.Count)] $k : coins.json に見つからないため飛ばします"; continue }
    $imgs = @()
    foreach ($side in 'obv', 'rev') {
      $name = "${k}_$side.jpg"
      $dest = Join-Path $OutDir "images\$name"
      if (-not (Test-Path $dest)) {
        & $wr r2 object get "avere-coin-images/coins/$name" --remote --file "$dest" 2>$null | Out-Null
        if ($LASTEXITCODE -ne 0 -and (Test-Path $dest)) { Remove-Item $dest }
      }
      if ((Test-Path $dest) -and (Get-Item $dest).Length -gt 0) { $imgs += $name }
    }
    Write-Host "   [$i/$($keys.Count)] $k : 画像 $($imgs.Count) 枚"
    $out += [ordered]@{
      key = $k; no = $c.no; lot = $c.id; cert = $c.cert; cat = $c.cat; name = $c.name
      ngc = $c.ngc; grade = $c.grade; price = $c.price; images = $imgs
    }
  }
} finally { Pop-Location }

Write-Host '3/3 pac-import.json を書き出します…'
$json = ConvertTo-Json -InputObject @($out) -Depth 5
[IO.File]::WriteAllText((Join-Path $OutDir 'pac-import.json'), $json, (New-Object Text.UTF8Encoding $false))
$noImg = @($out | Where-Object { $_.images.Count -eq 0 }).Count
Write-Host "完了: $($out.Count) 枚（画像なし $noImg 枚） → $OutDir"
