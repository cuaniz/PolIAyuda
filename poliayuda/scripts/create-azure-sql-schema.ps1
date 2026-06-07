<#
Deploys the PolIAyuda Azure SQL relational schema (init.sql) to a target
Azure SQL database.

This script replaces the legacy Dataverse schema deployment
(scripts/create-dataverse-schema.ps1) as the active persistence path.

Prerequisites:
- Azure CLI installed and authenticated with `az login`.
- sqlcmd (or Invoke-SqlCmd from SqlServer module) available.
- Target Azure SQL server firewall allows your IP.

Usage:
  $params = @{
    Server   = "poliayuda-sql.database.windows.net"
    Database = "poliayuda"
    User     = "poliayuda-admin"
    Password = (Read-Host -AsSecureString "Password")
  }
  .\scripts\create-azure-sql-schema.ps1 @params

  Or via connection string:
  .\scripts\create-azure-sql-schema.ps1 -ConnectionString "Server=...;..."

Note:
  The Server / Database / User parameters build a SQL authentication
  connection string.  For Managed Identity use `-ConnectionString`.
#>

param(
  [string]$Server,
  [string]$Database,
  [string]$User,
  [securestring]$Password,
  [string]$ConnectionString
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repoRoot = [System.IO.Directory]::GetParent($PSScriptRoot).FullName
$sqlFile  = Join-Path -Path $repoRoot -ChildPath 'azure-func\schema\init.sql'

if (-not (Test-Path -LiteralPath $sqlFile)) {
  Write-Error "Schema file not found: $sqlFile"
  exit 1
}

# Build connection string from individual parameters when not supplied directly
if (-not $ConnectionString) {
  if (-not $Server -or -not $Database -or -not $User -or -not $Password) {
    Write-Error @"
Missing connection parameters. Provide EITHER -ConnectionString
OR all of -Server, -Database, -User, -Password.
"@
    exit 1
  }

  $passwordPtr = [IntPtr]::Zero
  try {
    $passwordPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Password)
    $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto($passwordPtr)
    $ConnectionString = "Server=tcp:${Server},1433;Database=${Database};User Id=${User};Password=${plainPassword};Encrypt=yes;TrustServerCertificate=no;"
  } finally {
    if ($passwordPtr -ne [IntPtr]::Zero) {
      [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPtr)
    }
  }
}

Write-Host "Applying schema from: $sqlFile"

try {
  Add-Type -AssemblyName System.Data

  $sqlText = Get-Content -LiteralPath $sqlFile -Raw
  $batches = [regex]::Split($sqlText, '(?im)^\s*GO\s*;?\s*$') |
    Where-Object { -not [string]::IsNullOrWhiteSpace($_) }

  $connection = New-Object System.Data.SqlClient.SqlConnection $ConnectionString
  $connection.Open()

  try {
    foreach ($batch in $batches) {
      $command = $connection.CreateCommand()
      $command.CommandText = $batch
      $command.CommandTimeout = 120
      [void]$command.ExecuteNonQuery()
    }
  } finally {
    $connection.Close()
  }

  Write-Host "Schema applied successfully."
} catch {
  Write-Error "Schema deployment failed: $($_.Exception.Message)"
  exit 1
}
