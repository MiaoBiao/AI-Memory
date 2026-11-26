[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$MemoryRoot,

    [ValidateSet('all', 'antigravity', 'codex', 'claude', 'gemini', 'copilot', 'cursor', 'opencode', 'windsurf')]
    [string[]]$Targets = @('antigravity', 'codex'),

    [switch]$Init,

    [switch]$AutoDetect,

    [string[]]$CustomPath = @(),

    [ValidateSet('Marker', 'Symlink')]
    [string]$Mode = 'Marker',

    [switch]$PrintMcp,

    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$KitRoot = (Resolve-Path (Split-Path -Parent $PSScriptRoot)).Path
$TemplateDir = Join-Path $KitRoot 'template'

# Resolve MemoryRoot: explicit param > parent of scripts/ if it has RULES.md > cwd if it has RULES.md
if ([string]::IsNullOrWhiteSpace($MemoryRoot)) {
    if (Test-Path -LiteralPath (Join-Path $KitRoot 'RULES.md')) {
        $MemoryRoot = $KitRoot
    }
    elseif (Test-Path -LiteralPath (Join-Path (Get-Location).Path 'RULES.md')) {
        $MemoryRoot = (Get-Location).Path
    }
    else {
        throw "请通过 -MemoryRoot 指定你的私有记忆库路径（例如：.\scripts\setup.ps1 -Init -MemoryRoot D:\AI-MEMORY）"
    }
}

# Handle -Init: initialize a fresh private memory repo from template/ without overwriting existing RULES.md
$FullMemoryRoot = [IO.Path]::GetFullPath($MemoryRoot)
$RulesPath = Join-Path $FullMemoryRoot 'RULES.md'

if ($Init) {
    if (-not (Test-Path -LiteralPath $TemplateDir)) {
        throw "未找到模板目录：$TemplateDir"
    }
    if (Test-Path -LiteralPath $RulesPath) {
        Write-Host "[Init] 目标目录已存在 RULES.md，跳过模板复制（不会覆盖已有记忆）：$FullMemoryRoot" -ForegroundColor Yellow
    }
    elseif ($DryRun) {
        Write-Host "[DryRun][Init] 将复制模板 $TemplateDir -> $FullMemoryRoot，并初始化 Git 仓库（main 分支）" -ForegroundColor Cyan
    }
    else {
        New-Item -ItemType Directory -Path $FullMemoryRoot -Force | Out-Null
        Get-ChildItem -LiteralPath $TemplateDir -Force | ForEach-Object {
            Copy-Item -LiteralPath $_.FullName -Destination $FullMemoryRoot -Recurse -Force
        }
        Write-Host "[Init] 已从模板初始化私有记忆库：$FullMemoryRoot" -ForegroundColor Green

        if (-not (Test-Path -LiteralPath (Join-Path $FullMemoryRoot '.git'))) {
            Push-Location $FullMemoryRoot
            try {
                git init -b main | Out-Null
                Write-Host "[Init] 已初始化 Git 仓库（main 分支）。请按需关联私有远程仓库。" -ForegroundColor Green
            }
            finally {
                Pop-Location
            }
        }
    }
}

if (-not $DryRun) {
    if (-not (Test-Path -LiteralPath $RulesPath)) {
        throw "未在 $FullMemoryRoot 中找到 RULES.md。可添加 -Init 参数自动从 template/ 初始化。"
    }
    $FullMemoryRoot = (Resolve-Path -LiteralPath $FullMemoryRoot).Path
    $RulesPath = Join-Path $FullMemoryRoot 'RULES.md'
}

$BeginMarker = '<!-- BEGIN: ai-memory -->'
$EndMarker = '<!-- END: ai-memory -->'

$MarkerBlock = @(
    $BeginMarker
    '## Shared Long-Term Memory Entrypoint / 共享长期记忆入口 (managed by AIMemory)'
    "- Memory Root / 记忆库根目录: ``$FullMemoryRoot``"
    "- Read & follow before tasks / 开始任务前请先阅读并遵守: ``$RulesPath``"
    "- All relative paths in RULES.md (`profile.md`, `projects/...`, `archive/`) resolve relative to ``$FullMemoryRoot``."
    $EndMarker
) -join "`r`n"

$Catalog = @{
    antigravity = @{ Name = 'Antigravity';       Path = (Join-Path $HOME '.gemini\config\AGENTS.md');                   ProbeDir = (Join-Path $HOME '.gemini');           Mdc = $false }
    codex       = @{ Name = 'Codex';             Path = (Join-Path $HOME '.codex\AGENTS.md');                           ProbeDir = (Join-Path $HOME '.codex');            Mdc = $false }
    claude      = @{ Name = 'Claude Code';       Path = (Join-Path $HOME '.claude\CLAUDE.md');                          ProbeDir = (Join-Path $HOME '.claude');           Mdc = $false }
    gemini      = @{ Name = 'Gemini CLI';        Path = (Join-Path $HOME '.gemini\GEMINI.md');                          ProbeDir = (Join-Path $HOME '.gemini');           Mdc = $false }
    copilot     = @{ Name = 'GitHub Copilot';    Path = (Join-Path $HOME '.copilot\copilot-instructions.md');           ProbeDir = (Join-Path $HOME '.copilot');          Mdc = $false }
    cursor      = @{ Name = 'Cursor';            Path = (Join-Path $HOME '.cursor\rules\ai-memory.mdc');                ProbeDir = (Join-Path $HOME '.cursor');           Mdc = $true  }
    opencode    = @{ Name = 'OpenCode/DeepSeek'; Path = (Join-Path $HOME '.config\opencode\AGENTS.md');                 ProbeDir = (Join-Path $HOME '.config\opencode');  Mdc = $false }
    windsurf    = @{ Name = 'Windsurf';          Path = (Join-Path $HOME '.codeium\windsurf\memories\global_rules.md'); ProbeDir = (Join-Path $HOME '.codeium\windsurf'); Mdc = $false }
}

$SelectedEntries = @()

if ($AutoDetect) {
    foreach ($key in @('antigravity', 'codex', 'claude', 'gemini', 'copilot', 'cursor', 'opencode', 'windsurf')) {
        $item = $Catalog[$key]
        if (Test-Path -LiteralPath $item.ProbeDir) {
            $SelectedEntries += [pscustomobject]@{ Name = $item.Name; Path = $item.Path; Mdc = $item.Mdc }
        }
    }
}
else {
    $Keys = if ($Targets -contains 'all') {
        @('antigravity', 'codex', 'claude', 'gemini', 'copilot', 'cursor', 'opencode', 'windsurf')
    }
    else {
        $Targets | Select-Object -Unique
    }
    foreach ($key in $Keys) {
        $item = $Catalog[$key]
        $SelectedEntries += [pscustomobject]@{ Name = $item.Name; Path = $item.Path; Mdc = $item.Mdc }
    }
}

foreach ($cp in $CustomPath) {
    if (-not [string]::IsNullOrWhiteSpace($cp)) {
        $SelectedEntries += [pscustomobject]@{ Name = 'Custom Harness'; Path = $cp; Mdc = ($cp.EndsWith('.mdc')) }
    }
}

$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Set-MarkerEntry {
    param(
        [string]$ToolName,
        [string]$FilePath,
        [bool]$IsMdc
    )

    $Dir = Split-Path -Parent $FilePath
    $Exists = Test-Path -LiteralPath $FilePath

    if ($Exists) {
        $Item = Get-Item -LiteralPath $FilePath -Force
        if ($Item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            Write-Warning "[$ToolName] $FilePath 当前是软链接，已跳过（如需改用 Marker 模式，请先手动移除软链接）。"
            return
        }
        $Content = [IO.File]::ReadAllText($FilePath, [Text.Encoding]::UTF8)
    }
    else {
        $Content = ''
    }

    $Pattern = "(?s)$([regex]::Escape($BeginMarker)).*?$([regex]::Escape($EndMarker))"
    if ($Content -match $Pattern) {
        $Action = '更新已有标记块'
        $NewContent = [regex]::Replace($Content, $Pattern, $MarkerBlock)
    }
    elseif ([string]::IsNullOrWhiteSpace($Content)) {
        $Action = '新建入口文件并写入标记块'
        if ($IsMdc) {
            $MdcHeader = "---`r`ndescription: Shared long-term AI memory entrypoint`r`nalwaysApply: true`r`n---`r`n`r`n"
            $NewContent = $MdcHeader + $MarkerBlock + "`r`n"
        }
        else {
            $NewContent = $MarkerBlock + "`r`n"
        }
    }
    else {
        $Action = '保留原内容并在末尾追加标记块'
        $NewContent = $Content.TrimEnd("`r", "`n") + "`r`n`r`n" + $MarkerBlock + "`r`n"
    }

    if ($DryRun) {
        Write-Host "[DryRun][$ToolName] $Action -> $FilePath" -ForegroundColor Cyan
        return
    }

    if (-not (Test-Path -LiteralPath $Dir)) {
        New-Item -ItemType Directory -Path $Dir -Force | Out-Null
    }
    [IO.File]::WriteAllText($FilePath, $NewContent, $Utf8NoBom)
    Write-Host "[$ToolName] 已完成：$Action -> $FilePath" -ForegroundColor Green
}

function Set-SymlinkEntry {
    param(
        [string]$ToolName,
        [string]$FilePath
    )

    $Dir = Split-Path -Parent $FilePath

    if (Test-Path -LiteralPath $FilePath) {
        $Item = Get-Item -LiteralPath $FilePath -Force
        if ($Item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            if ($Item.Target -contains $RulesPath) {
                Write-Host "[$ToolName] 软链接已指向 $RulesPath，无需重复创建。" -ForegroundColor Green
                return
            }
        }
        $BackupPath = "$FilePath.bak.$(Get-Date -Format 'yyyyMMddHHmmss')"
        if ($DryRun) {
            Write-Host "[DryRun][$ToolName] 将备份原文件到 $BackupPath 并创建软链接 -> $RulesPath" -ForegroundColor Cyan
            return
        }
        Move-Item -LiteralPath $FilePath -Destination $BackupPath
        Write-Host "[$ToolName] 已备份原文件到：$BackupPath" -ForegroundColor Yellow
    }
    elseif ($DryRun) {
        Write-Host "[DryRun][$ToolName] 将创建软链接 $FilePath -> $RulesPath" -ForegroundColor Cyan
        return
    }

    if (-not (Test-Path -LiteralPath $Dir)) {
        New-Item -ItemType Directory -Path $Dir -Force | Out-Null
    }

    New-Item -ItemType SymbolicLink -Path $FilePath -Target $RulesPath | Out-Null
    Write-Host "[$ToolName] 已创建软链接：$FilePath -> $RulesPath" -ForegroundColor Green
}

function Show-McpSnippets {
    $McpEntry = ((Join-Path $KitRoot 'mcp-server\dist\src\index.js') -replace '\\', '/')
    $RootSlash = ($FullMemoryRoot -replace '\\', '/')

    Write-Host "`n=== MCP 配置片段（已填入本机真实路径）===" -ForegroundColor Cyan
    Write-Host "请先确保已在 mcp-server 目录执行过: npm install && npm run build" -ForegroundColor DarkGray

    Write-Host "`n[Antigravity / Gemini CLI / Cursor] (mcp_config.json / settings.json / mcp.json)" -ForegroundColor Yellow
    @"
{
  "mcpServers": {
    "ai-memory": {
      "command": "node",
      "args": ["$McpEntry", "--root", "$RootSlash"]
    }
  }
}
"@ | Write-Host

    Write-Host "`n[Codex] (~/.codex/config.toml)" -ForegroundColor Yellow
    @"
[mcp_servers.ai-memory]
command = "node"
args = ["$McpEntry", "--root", "$RootSlash"]
"@ | Write-Host

    Write-Host "`n[Claude Code] (命令行直接添加)" -ForegroundColor Yellow
    Write-Host "claude mcp add --scope user ai-memory -- node `"$McpEntry`" --root `"$RootSlash`""

    Write-Host "`n[GitHub Copilot (VS Code)] (.vscode/mcp.json)" -ForegroundColor Yellow
    @"
{
  "servers": {
    "ai-memory": {
      "type": "stdio",
      "command": "node",
      "args": ["$McpEntry", "--root", "$RootSlash"]
    }
  }
}
"@ | Write-Host

    Write-Host "`n[OpenCode / DeepSeek Harness] (~/.config/opencode/opencode.json)" -ForegroundColor Yellow
    @"
{
  "mcp": {
    "ai-memory": {
      "type": "local",
      "command": ["node", "$McpEntry", "--root", "$RootSlash"],
      "enabled": true
    }
  }
}
"@ | Write-Host
}

Write-Host "记忆库根目录：$FullMemoryRoot" -ForegroundColor White
Write-Host "配置模式：$Mode" -ForegroundColor White

if ($SelectedEntries.Count -eq 0) {
    Write-Warning "未匹配到任何目标入口。请通过 -Targets 指定工具或使用 -CustomPath 指定自定义规则文件路径。"
}
else {
    foreach ($entry in $SelectedEntries) {
        if ($Mode -eq 'Marker') {
            Set-MarkerEntry -ToolName $entry.Name -FilePath $entry.Path -IsMdc $entry.Mdc
        }
        else {
            Set-SymlinkEntry -ToolName $entry.Name -FilePath $entry.Path
        }
    }
}

if ($PrintMcp) {
    Show-McpSnippets
}
