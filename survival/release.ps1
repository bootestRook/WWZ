# Build a portable Windows x64 client and LAN host from the same game page.
# Run python -X utf8 -B survival/package.py before this script.
[CmdletBinding()]
param([switch]$Zip)

$ErrorActionPreference = 'Stop'
$utf8 = [Text.UTF8Encoding]::new($false)
[Console]::InputEncoding = $utf8
[Console]::OutputEncoding = $utf8
$OutputEncoding = $utf8

$root = Split-Path -Parent $PSScriptRoot
$name = '断潮-Windows'
$output = Join-Path $root "dist\$name"
$runtime = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
# Official Node.js v24.14.0 win-x64/node.exe; the complete matching notice is in launcher/.
# https://nodejs.org/dist/v24.14.0/SHASUMS256.txt
if ((Get-FileHash -LiteralPath $runtime -Algorithm SHA256).Hash -ne '63C259C81E5D472B5F11C8D506070130CB04A1ECF84B80377A34ED6EC9048088') {
    throw '请使用 Node.js v24.14.0 Windows x64 官方运行时及对应许可生成发行包。'
}
$lan = Join-Path $PSScriptRoot 'lan'
$ws = Join-Path $lan 'node_modules\ws'
$version = (Get-Content -LiteralPath "$lan\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).dependencies.ws
if ((Get-Content -LiteralPath "$ws\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version -ne $version) {
    throw '请在 survival/lan 目录运行 npm ci 后再打包。'
}

# Include only known deliverables. Never bundle saves or extra files from existing installations.
$files = [ordered]@{
    '单人游戏.cmd' = Join-Path $PSScriptRoot 'launcher\单人游戏.cmd'
    '启动断潮联机.cmd' = Join-Path $root '启动断潮联机.cmd'
    '游玩说明.txt' = Join-Path $PSScriptRoot '游玩说明.txt'
    'dist\断潮.html' = Join-Path $root 'dist\断潮.html'
    'runtime\node.exe' = $runtime
    'runtime\Node-LICENSE.txt' = Join-Path $PSScriptRoot 'launcher\Node-LICENSE.txt'
    'survival\launcher\start.cjs' = Join-Path $PSScriptRoot 'launcher\start.cjs'
    'survival\lan\server.cjs' = Join-Path $lan 'server.cjs'
    'survival\lan\rooms.cjs' = Join-Path $lan 'rooms.cjs'
}
foreach ($file in (Get-ChildItem -LiteralPath $ws -File -Recurse)) {
    $files["survival\lan\node_modules\ws\" + $file.FullName.Substring($ws.Length+1)] = $file.FullName
}
foreach ($file in $files.Values) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "发行包缺少 $file" }
}
foreach ($entry in $files.GetEnumerator()) {
    $to = Join-Path $output $entry.Key
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($to)) | Out-Null
    Copy-Item -LiteralPath $entry.Value -Destination $to -Force
}
& "$output\runtime\node.exe" "$output\survival\launcher\start.cjs" --check
if ($LASTEXITCODE -ne 0) { throw '发行包局域网自检失败。' }
Write-Output $output

if ($Zip) {
    Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem
    $temp = "$output.zip.tmp"
    $archive = [IO.File]::Create($temp)
    try {
        $z = [IO.Compression.ZipArchive]::new($archive,[IO.Compression.ZipArchiveMode]::Create,$true,$utf8)
        try {
            foreach ($relative in $files.Keys) {
                $entryPath = "$name/" + $relative.Replace('\','/')
                [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z,(Join-Path $output $relative),$entryPath) | Out-Null
            }
        } finally { $z.Dispose() }
    } finally { $archive.Dispose() }
    Move-Item -LiteralPath $temp -Destination "$output.zip" -Force
    Get-FileHash -LiteralPath "$output.zip" -Algorithm SHA256 | Format-List
}
