param(
    [Parameter(Mandatory = $true)]
    [string]$TargetDrive,
    [string]$ContainerName = "store-postgres",
    [string]$DatabaseName = "store_management",
    [string]$DatabaseUser = "postgres"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $TargetDrive)) {
    Write-Host "Creating backup directory: $TargetDrive"
    New-Item -ItemType Directory -Path $TargetDrive -Force | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$sqlFile = Join-Path $TargetDrive "store_management_backup_$timestamp.sql"
$checksumFile = "$sqlFile.sha256"

Write-Host "Running pg_dump from Docker container '$ContainerName'..."
docker exec $ContainerName pg_dump -U $DatabaseUser -d $DatabaseName --clean --if-exists | Out-File -FilePath $sqlFile -Encoding utf8

if ($LASTEXITCODE -ne 0 -or -not (Test-Path $sqlFile)) {
    throw "Backup failed. Ensure Docker container '$ContainerName' is running."
}

$hash = (Get-FileHash -Path $sqlFile -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $(Split-Path $sqlFile -Leaf)" | Out-File -FilePath $checksumFile -Encoding ascii

$sizeMb = [Math]::Round((Get-Item $sqlFile).Length / 1MB, 2)
Write-Host ""
Write-Host "Backup completed successfully!"
Write-Host "  SQL File : $sqlFile ($sizeMb MB)"
Write-Host "  SHA-256  : $hash"
Write-Host "  Checksum : $checksumFile"
Write-Host ""
Write-Host "Security tip: Keep this external device encrypted (BitLocker) and stored offline."
