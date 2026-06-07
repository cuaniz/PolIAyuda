<#
LEGACY — Active persistence has moved to Azure SQL (see create-azure-sql-schema.ps1).
Kept as reference/backup only. Do NOT use for new deployments.

Creates the Dataverse schema used by PolIAyuda analytics/integration.

Prerequisites:
- Azure CLI installed and authenticated with `az login`.
- Current user must have maker/admin permissions in the target Dataverse environment.

Usage:
  powershell -ExecutionPolicy Bypass -File .\scripts\create-dataverse-schema.ps1

Optional:
  powershell -ExecutionPolicy Bypass -File .\scripts\create-dataverse-schema.ps1 -EnvironmentUrl "https://org44aa7eaf.crm.dynamics.com"
#>

[CmdletBinding()]
param(
  [string]$EnvironmentUrl = "https://org44aa7eaf.crm.dynamics.com",
  [string]$PublisherUniqueName = "poliayuda",
  [string]$SolutionUniqueName = "poliayuda_core",
  [string]$CustomizationPrefix = "payu",
  [int]$LanguageCode = 3082
)

$ErrorActionPreference = "Stop"
$EnvironmentUrl = $EnvironmentUrl.TrimEnd("/")
$ApiUrl = "$EnvironmentUrl/api/data/v9.2"
$TableSchemaName = "${CustomizationPrefix}_PoliayudaInteraction"
$TableLogicalName = $TableSchemaName.ToLowerInvariant()

function Get-DataverseAccessToken {
  $token = az account get-access-token --resource $EnvironmentUrl --query accessToken -o tsv

  if ([string]::IsNullOrWhiteSpace($token)) {
    throw "Azure CLI did not return an access token. Run 'az login' and try again."
  }

  return $token.Trim()
}

$AccessToken = Get-DataverseAccessToken

function New-Label([string]$Text) {
  return @{
    "@odata.type" = "Microsoft.Dynamics.CRM.Label"
    LocalizedLabels = @(
      @{
        "@odata.type" = "Microsoft.Dynamics.CRM.LocalizedLabel"
        Label = $Text
        LanguageCode = $LanguageCode
      }
    )
  }
}

function Get-RequiredLevel {
  return @{
    Value = "None"
    CanBeChanged = $true
    ManagedPropertyLogicalName = "canmodifyrequirementlevelsettings"
  }
}

function Invoke-DataverseApi {
  param(
    [Parameter(Mandatory = $true)][string]$Method,
    [Parameter(Mandatory = $true)][string]$Path,
    [object]$Body,
    [switch]$UseSolutionHeader
  )

  $headers = @{
    Authorization = "Bearer $AccessToken"
    Accept = "application/json"
    "Content-Type" = "application/json; charset=utf-8"
    "OData-MaxVersion" = "4.0"
    "OData-Version" = "4.0"
  }

  if ($UseSolutionHeader) {
    $headers["MSCRM.SolutionUniqueName"] = $SolutionUniqueName
  }

  $uri = if ($Path.StartsWith("http")) { $Path } else { "$ApiUrl/$Path" }

  if ($null -ne $Body) {
    $json = $Body | ConvertTo-Json -Depth 80
    return Invoke-RestMethod -Method $Method -Uri $uri -Headers $headers -Body $json
  }

  return Invoke-RestMethod -Method $Method -Uri $uri -Headers $headers
}

function Test-DataversePath([string]$Path) {
  try {
    Invoke-DataverseApi -Method "GET" -Path $Path | Out-Null
    return $true
  }
  catch {
    $response = $_.Exception.Response
    if ($null -ne $response -and [int]$response.StatusCode -eq 404) {
      return $false
    }

    throw
  }
}

function Get-FirstValue([string]$Path) {
  $result = Invoke-DataverseApi -Method "GET" -Path $Path
  if ($null -eq $result.value -or $result.value.Count -eq 0) {
    return $null
  }

  return $result.value[0]
}

function Ensure-Publisher {
  $filter = "publishers?`$select=publisherid,uniquename&`$filter=uniquename eq '$PublisherUniqueName'"
  $existing = Get-FirstValue -Path $filter

  if ($null -ne $existing) {
    Write-Host "Publisher already exists: $PublisherUniqueName"
    return $existing.publisherid
  }

  Write-Host "Creating publisher: $PublisherUniqueName"
  $publisher = @{
    uniquename = $PublisherUniqueName
    friendlyname = "PolIAyuda Publisher"
    description = "Publisher for PolIAyuda customizations."
    customizationprefix = $CustomizationPrefix
    customizationoptionvalueprefix = 92765
  }

  Invoke-DataverseApi -Method "POST" -Path "publishers" -Body $publisher | Out-Null
  $created = Get-FirstValue -Path $filter

  if ($null -eq $created) {
    throw "Publisher was created but could not be retrieved."
  }

  return $created.publisherid
}

function Ensure-Solution([string]$PublisherId) {
  $filter = "solutions?`$select=solutionid,uniquename&`$filter=uniquename eq '$SolutionUniqueName'"
  $existing = Get-FirstValue -Path $filter

  if ($null -ne $existing) {
    Write-Host "Solution already exists: $SolutionUniqueName"
    return
  }

  Write-Host "Creating solution: $SolutionUniqueName"
  $solution = @{
    uniquename = $SolutionUniqueName
    friendlyname = "PolIAyuda Core"
    description = "Core Dataverse customizations for PolIAyuda."
    version = "1.0.0.0"
    "publisherid@odata.bind" = "/publishers($PublisherId)"
  }

  Invoke-DataverseApi -Method "POST" -Path "solutions" -Body $solution | Out-Null
}

function New-StringColumn([string]$SchemaName, [string]$DisplayName, [string]$Description, [int]$MaxLength = 200) {
  return @{
    "@odata.type" = "Microsoft.Dynamics.CRM.StringAttributeMetadata"
    AttributeType = "String"
    AttributeTypeName = @{ Value = "StringType" }
    SchemaName = $SchemaName
    DisplayName = New-Label $DisplayName
    Description = New-Label $Description
    RequiredLevel = Get-RequiredLevel
    FormatName = @{ Value = "Text" }
    MaxLength = $MaxLength
  }
}

function New-MemoColumn([string]$SchemaName, [string]$DisplayName, [string]$Description, [int]$MaxLength = 10000) {
  return @{
    "@odata.type" = "Microsoft.Dynamics.CRM.MemoAttributeMetadata"
    AttributeType = "Memo"
    AttributeTypeName = @{ Value = "MemoType" }
    SchemaName = $SchemaName
    DisplayName = New-Label $DisplayName
    Description = New-Label $Description
    RequiredLevel = Get-RequiredLevel
    Format = "TextArea"
    ImeMode = "Disabled"
    MaxLength = $MaxLength
    IsLocalizable = $false
  }
}

function New-IntegerColumn([string]$SchemaName, [string]$DisplayName, [string]$Description, [int]$MinValue = 0, [int]$MaxValue = 1000000) {
  return @{
    "@odata.type" = "Microsoft.Dynamics.CRM.IntegerAttributeMetadata"
    AttributeType = "Integer"
    AttributeTypeName = @{ Value = "IntegerType" }
    SchemaName = $SchemaName
    DisplayName = New-Label $DisplayName
    Description = New-Label $Description
    RequiredLevel = Get-RequiredLevel
    Format = "None"
    SourceTypeMask = 0
    MinValue = $MinValue
    MaxValue = $MaxValue
  }
}

function New-BooleanColumn([string]$SchemaName, [string]$DisplayName, [string]$Description) {
  return @{
    "@odata.type" = "Microsoft.Dynamics.CRM.BooleanAttributeMetadata"
    AttributeType = "Boolean"
    AttributeTypeName = @{ Value = "BooleanType" }
    SchemaName = $SchemaName
    DisplayName = New-Label $DisplayName
    Description = New-Label $Description
    RequiredLevel = Get-RequiredLevel
    DefaultValue = $false
    OptionSet = @{
      OptionSetType = "Boolean"
      TrueOption = @{
        Value = 1
        Label = New-Label "Sí"
      }
      FalseOption = @{
        Value = 0
        Label = New-Label "No"
      }
    }
  }
}

function Ensure-Table {
  $exists = Test-DataversePath -Path "EntityDefinitions(LogicalName='$TableLogicalName')?`$select=LogicalName"

  if ($exists) {
    Write-Host "Table already exists: $TableLogicalName"
    return
  }

  Write-Host "Creating table: $TableSchemaName"
  $table = @{
    "@odata.type" = "Microsoft.Dynamics.CRM.EntityMetadata"
    SchemaName = $TableSchemaName
    DisplayName = New-Label "Interacción PolIAyuda"
    DisplayCollectionName = New-Label "Interacciones PolIAyuda"
    Description = New-Label "Registro de preguntas, respuestas y contexto de uso de PolIAyuda."
    OwnershipType = "UserOwned"
    IsActivity = $false
    HasActivities = $false
    HasNotes = $false
    Attributes = @(
      @{
        "@odata.type" = "Microsoft.Dynamics.CRM.StringAttributeMetadata"
        AttributeType = "String"
        AttributeTypeName = @{ Value = "StringType" }
        SchemaName = "${CustomizationPrefix}_Pregunta"
        DisplayName = New-Label "Pregunta"
        Description = New-Label "Resumen o texto inicial de la pregunta del estudiante."
        IsPrimaryName = $true
        RequiredLevel = Get-RequiredLevel
        FormatName = @{ Value = "Text" }
        MaxLength = 300
      }
    )
  }

  Invoke-DataverseApi -Method "POST" -Path "EntityDefinitions" -Body $table -UseSolutionHeader | Out-Null
}

function Ensure-Column([hashtable]$Column) {
  $logicalName = $Column.SchemaName.ToLowerInvariant()
  $path = "EntityDefinitions(LogicalName='$TableLogicalName')/Attributes(LogicalName='$logicalName')?`$select=LogicalName"
  $exists = Test-DataversePath -Path $path

  if ($exists) {
    Write-Host "Column already exists: $logicalName"
    return
  }

  Write-Host "Creating column: $($Column.SchemaName)"
  $createPath = "EntityDefinitions(LogicalName='$TableLogicalName')/Attributes"
  Invoke-DataverseApi -Method "POST" -Path $createPath -Body $Column -UseSolutionHeader | Out-Null
}

$publisherId = Ensure-Publisher
Ensure-Solution -PublisherId $publisherId
Ensure-Table

$columns = @(
  New-MemoColumn "${CustomizationPrefix}_PreguntaCompleta" "Pregunta completa" "Texto completo de la pregunta enviada por el estudiante." 10000
  New-MemoColumn "${CustomizationPrefix}_Respuesta" "Respuesta" "Respuesta generada o fallback educativo entregado al estudiante." 20000
  New-StringColumn "${CustomizationPrefix}_Fuente" "Fuente" "Proveedor o fuente de la respuesta: gemini, fallback, sqlite, etc." 100
  New-StringColumn "${CustomizationPrefix}_TipoRespuesta" "Tipo de respuesta" "Clasificación online/offline/local de la respuesta." 50
  New-StringColumn "${CustomizationPrefix}_Tema" "Tema" "Tema académico asociado a la pregunta." 100
  New-StringColumn "${CustomizationPrefix}_Materia" "Materia" "Materia o asignatura relacionada." 100
  New-StringColumn "${CustomizationPrefix}_Semestre" "Semestre" "Semestre del estudiante o grupo." 50
  New-StringColumn "${CustomizationPrefix}_Grupo" "Grupo" "Grupo académico relacionado." 50
  New-StringColumn "${CustomizationPrefix}_Turno" "Turno" "Turno académico relacionado." 50
  New-StringColumn "${CustomizationPrefix}_RolUsuario" "Rol de usuario" "Rol que generó la interacción: estudiante, docente u otro." 50
  New-StringColumn "${CustomizationPrefix}_ModeloIA" "Modelo IA" "Modelo usado por el backend, por ejemplo gemini-3.5-flash." 100
  New-StringColumn "${CustomizationPrefix}_Feedback" "Feedback" "Valor de retroalimentación del usuario sobre la respuesta." 50
  New-StringColumn "${CustomizationPrefix}_Status" "Estado" "Estado de procesamiento reportado por la app o backend." 50
  New-StringColumn "${CustomizationPrefix}_AppCreatedAt" "Fecha app" "Timestamp generado por la app o Azure Function en formato ISO." 50
  New-IntegerColumn "${CustomizationPrefix}_LatencyMs" "Latencia ms" "Tiempo aproximado de respuesta en milisegundos." 0 1000000
  New-BooleanColumn "${CustomizationPrefix}_OfflineFallback" "Fallback offline" "Indica si la respuesta terminó usando fallback offline/local."
  New-MemoColumn "${CustomizationPrefix}_MetadataJson" "Metadata JSON" "Datos adicionales serializados como JSON para trazabilidad." 20000
)

foreach ($column in $columns) {
  Ensure-Column -Column $column
}

Write-Host "Publishing Dataverse customizations..."
Invoke-DataverseApi -Method "POST" -Path "PublishAllXml" -Body @{} | Out-Null

Write-Host "Done. Table logical name: $TableLogicalName"
Write-Host "Entity set name should be close to: $($TableLogicalName)s"
