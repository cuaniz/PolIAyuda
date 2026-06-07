<#
Registers the Azure Function Managed Identity as an Application User in Dataverse.
#>
[CmdletBinding()]
param(
  [string]$EnvironmentUrl = "https://org44aa7eaf.crm.dynamics.com",
  [string]$AppId = "b6dc8348-87e6-43a2-9b53-fff02afb965a"
)

$ErrorActionPreference = "Stop"
$EnvironmentUrl = $EnvironmentUrl.TrimEnd("/")
$ApiUrl = "$EnvironmentUrl/api/data/v9.2"

$token = az account get-access-token --resource $EnvironmentUrl --query accessToken -o tsv
if ([string]::IsNullOrWhiteSpace($token)) { throw "No token." }
$token = $token.Trim()

$h = @{
  Authorization = "Bearer $token"
  Accept = "application/json; odata.metadata=full"
  "Content-Type" = "application/json; charset=utf-8"
  "OData-MaxVersion" = "4.0"
  "OData-Version" = "4.0"
  Prefer = "return=representation"
}

# Check existing
$check = Invoke-RestMethod -Method GET -Uri "$ApiUrl/systemusers?`$filter=applicationid eq '$AppId'&`$select=systemuserid,fullname" -Headers $h
if ($check.value.Count -gt 0) {
  Write-Host "Already exists: $($check.value[0].fullname) ($($check.value[0].systemuserid))"
  exit 0
}

# Get business unit
$bu = Invoke-RestMethod -Method GET -Uri "$ApiUrl/businessunits?`$top=1&`$select=businessunitid" -Headers $h
if ($bu.value.Count -eq 0) { throw "No business unit." }
$buId = $bu.value[0].businessunitid
Write-Host "Business unit: $buId"

# Create application user with OData bind for businessunit
$body = @{
  applicationid = $AppId
  "businessunitid@odata.bind" = "/businessunits($buId)"
  accessmode = 0
} | ConvertTo-Json -Depth 5

Write-Host "Creating application user..."
try {
  $r = Invoke-RestMethod -Method POST -Uri "$ApiUrl/systemusers" -Headers $h -Body $body
  Write-Host "Response: $($r | ConvertTo-Json -Depth 3)"
  $userId = $r.systemuserid
}
catch {
  if ($_.Exception.Response.StatusCode.value__ -eq 204) {
    Write-Host "Created (204 No Content) - OK"
    $userId = $_.Exception.Response.Headers["OData-EntityId"]
    if ($userId) {
      $userId = ($userId -split '[()]')[1]
      Write-Host "User ID from header: $userId"
    }
  } else {
    $sr = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
    Write-Host "Error: $($sr.ReadToEnd())"
    throw
  }
}

if (-not $userId) {
  # Try to find by applicationid
  Start-Sleep -Seconds 3
  $found = Invoke-RestMethod -Method GET -Uri "$ApiUrl/systemusers?`$filter=applicationid eq '$AppId'&`$select=systemuserid" -Headers $h
  if ($found.value.Count -gt 0) {
    $userId = $found.value[0].systemuserid
    Write-Host "Found user: $userId"
  } else {
    throw "Could not find created user."
  }
}

Write-Host "User ID: $userId"

# Get role
$role = Invoke-RestMethod -Method GET -Uri "$ApiUrl/roles?`$filter=name eq 'Administrador del sistema'&`$select=roleid" -Headers $h
if ($role.value.Count -eq 0) { throw "Role not found." }
$roleId = $role.value[0].roleid

# Assign role
$nav = "$ApiUrl/systemusers($userId)/systemuserroles_association"
$roleBody = @{ "@odata.id" = "$ApiUrl/roles($roleId)" } | ConvertTo-Json
Invoke-RestMethod -Method POST -Uri $nav -Headers $h -Body $roleBody | Out-Null
Write-Host "Role assigned. Done."
