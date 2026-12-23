<#
Makes a copy of the live database on this PC, and checks that it can be read back.
Needs Docker. How to set it up, and how to restore: README.md, Backups.

  powershell -ExecutionPolicy Bypass -File server\scripts\backup-db.ps1

The database's address (the Supabase session pooler string) is read from a file
outside the repository, so it is never typed on a command line or committed.
The copies hold customers' contact details: keep them on an encrypted drive.
#>
param(
  [string]$AddressFile = "$env:USERPROFILE\.adurofie\admin-db-url.txt",
  [string]$Folder = "$env:USERPROFILE\.adurofie\admin-backups",
  [int]$Keep = 30
)
$ErrorActionPreference = 'Stop'

if (-not (Test-Path $AddressFile)) { throw "Put the database's address in $AddressFile first (README.md, Backups)" }
New-Item -ItemType Directory -Force $Folder | Out-Null
$name = "admin-$(Get-Date -Format yyyy-MM-dd-HHmmss).dump"
try {
  # Prisma's own settings after the ? (connection_limit) mean nothing to pg_dump
  $env:PGURL = (Get-Content $AddressFile -Raw).Trim() -replace '\?.*$', ''
  # Written as .partial until it is whole and holds the licences
  docker run --rm -e PGURL -v "${Folder}:/out" postgres:17-alpine sh -c "pg_dump `"`$PGURL`" --format=custom --schema=public --no-owner --no-privileges --file=/out/$name.partial && pg_restore --list /out/$name.partial | grep -q 'TABLE DATA public licenses' && mv /out/$name.partial /out/$name"
  if ($LASTEXITCODE -ne 0) { throw 'The backup failed: nothing was kept, and the earlier copies are still there' }
} finally {
  Remove-Item Env:PGURL -ErrorAction SilentlyContinue
  Remove-Item (Join-Path $Folder "$name.partial") -ErrorAction SilentlyContinue
}
$copy = Get-Item (Join-Path $Folder $name)
Get-ChildItem $Folder -Filter 'admin-*.dump' | Sort-Object Name -Descending | Select-Object -Skip $Keep | Remove-Item
"Saved $($copy.FullName) ($([math]::Round($copy.Length / 1KB)) KB)"
