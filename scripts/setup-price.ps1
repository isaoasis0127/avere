# 価格表示版（/price）の設定を一度に行う
# 使い方（avere フォルダで）:  powershell -ExecutionPolicy Bypass -File .\scripts\setup-price.ps1
#  1. 閲覧専用アカウント（サーバー専用）を Firebase に作成
#  2. その UID を firestore.rules に書き込み、ルールを反映
#  3. 共通パスワードと閲覧専用アカウントを Netlify に登録
#  4. git push して再デプロイ
param([string]$ViewerEmail = 'price-viewer@pac-online.netlify.app')
$ErrorActionPreference = 'Continue'
Set-Location (Split-Path $PSScriptRoot -Parent)

$envLine = Get-Content .env.local -Encoding UTF8 | Where-Object { $_ -match '^NEXT_PUBLIC_FIREBASE_API_KEY=' } | Select-Object -First 1
if (-not $envLine) { Write-Host '.env.local に NEXT_PUBLIC_FIREBASE_API_KEY がありません' -ForegroundColor Red; exit 1 }
$apiKey = ($envLine -split '=', 2)[1].Trim().Trim('"')

# 共通パスワード（画面には表示しない）
$sec = Read-Host '価格表示版の共通パスワードを入力してください' -AsSecureString
$common = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
if ($common.Length -lt 6) { Write-Host 'パスワードは6文字以上にしてください' -ForegroundColor Red; exit 1 }

Write-Host '1/4 閲覧専用アカウントを作成します…'
$chars = [char[]]'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
$viewerPw = -join (1..32 | ForEach-Object { $chars | Get-Random })
$body = @{ email = $ViewerEmail; password = $viewerPw; returnSecureToken = $true } | ConvertTo-Json
try {
  $r = Invoke-RestMethod -Method Post -Uri "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=$apiKey" -ContentType 'application/json' -Body $body
} catch {
  $msg = $_.ErrorDetails.Message
  if ($msg -match 'EMAIL_EXISTS') {
    Write-Host "$ViewerEmail はすでに作成済みです。Firebase の Authentication で削除してから、もう一度実行してください。" -ForegroundColor Red
  } else { Write-Host "作成できませんでした: $msg" -ForegroundColor Red }
  exit 1
}
$uid = $r.localId
Write-Host "   作成しました（UID: $uid）"

Write-Host '2/4 Firestore のルールに登録して反映します…'
$rules = Get-Content firestore.rules -Raw -Encoding UTF8
$rules = [regex]::Replace($rules, '\[[^\]]*/\*PRICE_VIEWER_UIDS\*/\]', "['$uid' /*PRICE_VIEWER_UIDS*/]")
[IO.File]::WriteAllText((Resolve-Path firestore.rules), $rules, (New-Object Text.UTF8Encoding $false))
firebase deploy --only firestore:rules
if ($LASTEXITCODE -ne 0) { Write-Host 'ルールを反映できませんでした' -ForegroundColor Red; exit 1 }

Write-Host '3/4 Netlify に登録します…'
netlify env:set PRICE_BASIC_PASSWORD "$common"
netlify env:set PRICE_VIEWER_EMAIL "$ViewerEmail"
netlify env:set PRICE_VIEWER_PASSWORD "$viewerPw"

Write-Host '4/4 再デプロイします…'
git add firestore.rules
git commit -m "価格表示版の閲覧専用アカウントを登録"
git push
Write-Host '完了しました。Netlify のデプロイが終わったら /price を開いてください（ID は空欄、共通パスワードを入力）。' -ForegroundColor Green
