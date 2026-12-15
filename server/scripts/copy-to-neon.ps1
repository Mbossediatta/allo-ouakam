# Copie la base locale (DATABASE_URL de server\.env) vers une base Neon vide, pour la présentation.
# Lancement, depuis le dossier du projet :
#   powershell -ExecutionPolicy Bypass -File server\scripts\copy-to-neon.ps1
# La chaîne Neon est demandée sans s'afficher ; elle n'est enregistrée nulle part.

$ErrorActionPreference = 'Stop'
$bin = 'C:\Program Files\PostgreSQL\15\bin'
foreach ($tool in 'pg_dump.exe', 'pg_restore.exe', 'psql.exe') {
  if (-not (Test-Path (Join-Path $bin $tool))) { throw "Outil introuvable : $bin\$tool" }
}

# Base locale
$envFile = Join-Path $PSScriptRoot '..\.env'
$line = Get-Content $envFile | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
if (-not $line) { throw 'DATABASE_URL introuvable dans server\.env' }
$local = ($line -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")

# Base Neon
$secure = Read-Host 'Collez la chaine de connexion Neon avec un CLIC DROIT, puis Entree (elle ne s''affiche pas)' -AsSecureString
$neon = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
$neon = $neon.Trim().Trim('"').Trim("'") -replace '[&?]channel_binding=require', ''
if ($neon -notmatch '^postgres(ql)?://.+\.neon\.tech/') { throw "Ce n'est pas une adresse Neon (postgresql://...neon.tech/...)." }

Write-Host "`n1/4 Verification que la base Neon est vide..."
$existing = & "$bin\psql.exe" -d $neon -tAc "SELECT to_regclass('public.schema_version') IS NOT NULL"
if ($LASTEXITCODE) { throw 'Connexion a Neon impossible : verifiez la chaine de connexion.' }
if ("$existing".Trim() -eq 't') { throw 'La base Neon contient deja des tables : copie annulee pour ne rien ecraser.' }

$dump = Join-Path $env:TEMP 'ouakam.dump'
try {
  Write-Host '2/4 Export de la base locale...'
  & "$bin\pg_dump.exe" --no-owner --no-acl --format=custom -f $dump -d $local
  if ($LASTEXITCODE) { throw 'Export de la base locale impossible (pg_dump).' }

  Write-Host '3/4 Import dans Neon (photos et video comprises, 1 a 2 minutes)...'
  & "$bin\pg_restore.exe" --no-owner --no-acl -d $neon $dump
  if ($LASTEXITCODE) { Write-Warning 'pg_restore a signale des avertissements : verifiez le controle ci-dessous.' }

  Write-Host '4/4 Securite : sessions fermees, compte de developpement (77 000 00 00) desactive...'
  & "$bin\psql.exe" -d $neon -q -c "DELETE FROM sessions; UPDATE staff SET active = false WHERE phone = '770000000';"
  if ($LASTEXITCODE) { throw 'Nettoyage impossible : desactivez le compte 770000000 a la main avant la mise en ligne.' }

  Write-Host "`nControle de la base Neon :"
  & "$bin\psql.exe" -d $neon -c "SELECT (SELECT version FROM schema_version) AS migration, (SELECT count(*) FROM files WHERE data IS NOT NULL) AS fichiers, (SELECT count(*) FROM announcements) AS actualites, (SELECT count(*) FROM realisations) AS realisations, (SELECT count(*) FROM staff WHERE active) AS comptes_actifs, (SELECT count(*) FROM staff WHERE phone = '770000000' AND active) AS compte_dev_actif;"
  Write-Host 'Termine. Vous pouvez lancer le Blueprint sur Render.'
}
finally {
  if (Test-Path $dump) { Remove-Item $dump }
  $neon = $null
}
