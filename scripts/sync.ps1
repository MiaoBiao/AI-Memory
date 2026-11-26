[CmdletBinding()]
param(
    [string]$MemoryRoot,
    [string[]]$Files,
    [string]$Message,
    [switch]$SkipPush
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($MemoryRoot)) {
    $ParentDir = (Resolve-Path (Split-Path -Parent $PSScriptRoot)).Path
    if (Test-Path -LiteralPath (Join-Path $ParentDir 'RULES.md')) {
        $MemoryRoot = $ParentDir
    }
    else {
        $MemoryRoot = (Get-Location).Path
    }
}

$RepoRoot = (Resolve-Path -LiteralPath $MemoryRoot).Path
Push-Location $RepoRoot

try {
    $null = git rev-parse --is-inside-work-tree 2>$null
    if ($LASTEXITCODE -ne 0) {
        throw "当前目录不是 Git 仓库：$RepoRoot"
    }

    $GitDir = (git rev-parse --git-dir).Trim()
    if ((Test-Path (Join-Path $GitDir 'rebase-merge')) -or (Test-Path (Join-Path $GitDir 'rebase-apply')) -or (Test-Path (Join-Path $GitDir 'MERGE_HEAD'))) {
        throw "检测到未完成的 rebase 或 merge，请先解决冲突并完成操作后再运行同步脚本。"
    }

    Write-Host "`n=== 1. 当前状态 (git status) ===" -ForegroundColor Cyan
    git status -sb

    $StatusLines = @(git status --porcelain)
    if ($StatusLines.Count -gt 0) {
        Write-Host "`n=== 2. 变更预览 (git diff) ===" -ForegroundColor Cyan
        git diff
        $StagedPreview = @(git diff --cached --name-only)
        if ($StagedPreview.Count -gt 0) {
            Write-Host "`n--- 已暂存变更 (git diff --cached) ---" -ForegroundColor DarkCyan
            git diff --cached
        }

        $Untracked = @(git ls-files --others --exclude-standard)
        if ($Untracked.Count -gt 0) {
            Write-Host "`n--- 未跟踪文件 ---" -ForegroundColor DarkCyan
            $Untracked | ForEach-Object { Write-Host "  $_" }
        }

        Write-Host "`n=== 3. 选择要提交的文件 ===" -ForegroundColor Cyan
        if ($Files -and $Files.Count -gt 0) {
            git add -- $Files
        }
        else {
            Write-Host "输入要暂存提交的文件路径（空格分隔），输入 'all' 暂存全部改动，直接回车仅提交已暂存文件，输入 'q' 取消：" -ForegroundColor Yellow
            $Choice = (Read-Host '选择').Trim()
            if ($Choice -eq 'q') {
                Write-Host "已取消同步。" -ForegroundColor Yellow
                return
            }
            elseif ($Choice -eq 'all') {
                git add -A
            }
            elseif (-not [string]::IsNullOrWhiteSpace($Choice)) {
                $Selected = $Choice -split '\s+'
                git add -- $Selected
            }
        }

        $StagedFiles = @(git diff --cached --name-only)
        if ($StagedFiles.Count -eq 0) {
            Write-Host "没有已暂存的改动，跳过提交。" -ForegroundColor Yellow
        }
        else {
            Write-Host "`n=== 4. 提交前敏感内容检查 ===" -ForegroundColor Cyan
            $Findings = @()

            $BlockedFilePatterns = @(
                '(^|[\\/])\.env(\.|$)',
                '\.(pem|key|p12|pfx)$',
                '(^|[\\/])id_(rsa|ed25519)$'
            )

            foreach ($f in $StagedFiles) {
                foreach ($bp in $BlockedFilePatterns) {
                    if ($f -match $bp) {
                        $Findings += "[敏感文件名] $f"
                    }
                }
            }

            $SecretPatterns = @(
                @{ Name = '私钥头'; Regex = '-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----' },
                @{ Name = 'GitHub Token'; Regex = '(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})' },
                @{ Name = 'OpenAI/通用 sk- Key'; Regex = '\bsk-[A-Za-z0-9_-]{20,}\b' },
                @{ Name = 'AWS Access Key'; Regex = '\bAKIA[0-9A-Z]{16}\b' },
                @{ Name = 'Google API Key'; Regex = '\bAIza[0-9A-Za-z_-]{35}\b' },
                @{ Name = 'Slack Token'; Regex = '\bxox[baprs]-[A-Za-z0-9-]{10,}\b' },
                @{ Name = '疑似明文凭证赋值'; Regex = '(?i)\b(api[_-]?key|access[_-]?token|secret[_-]?key|password|passwd)\b\s*[:=]\s*["'']?[A-Za-z0-9_\-\/\+=]{12,}["'']?' }
            )

            $CurrentFile = ''
            $DiffLines = @(git diff --cached -U0)
            foreach ($line in $DiffLines) {
                if ($line -match '^\+\+\+ b/(.+)$') {
                    $CurrentFile = $Matches[1]
                    continue
                }
                if ($line.StartsWith('+') -and -not $line.StartsWith('+++')) {
                    $Body = $line.Substring(1)
                    foreach ($sp in $SecretPatterns) {
                        if ($Body -match $sp.Regex) {
                            $Preview = if ($Body.Length -gt 100) { $Body.Substring(0, 100) + '...' } else { $Body }
                            $Findings += "[$($sp.Name)] $CurrentFile : $Preview"
                        }
                    }
                }
            }

            if ($Findings.Count -gt 0) {
                Write-Host "检测到疑似敏感内容，已中止提交！" -ForegroundColor Red
                $Findings | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
                Write-Host "请清理上述内容（若已曾误提交过密钥，请先吊销或轮换密钥再清理 Git 历史）。" -ForegroundColor Yellow
                exit 1
            }

            Write-Host "敏感内容检查通过。待提交文件：" -ForegroundColor Green
            $StagedFiles | ForEach-Object { Write-Host "  $_" }

            if ([string]::IsNullOrWhiteSpace($Message)) {
                $DefaultMsg = "memory: sync $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
                $InputMsg = (Read-Host "提交说明（直接回车使用默认: '$DefaultMsg'，输入 'q' 取消）").Trim()
                if ($InputMsg -eq 'q') {
                    Write-Host "已取消提交（文件保留在暂存区）。" -ForegroundColor Yellow
                    return
                }
                $Message = if ([string]::IsNullOrWhiteSpace($InputMsg)) { $DefaultMsg } else { $InputMsg }
            }

            git commit -m $Message
            if ($LASTEXITCODE -ne 0) {
                throw "git commit 失败。"
            }
        }
    }
    else {
        Write-Host "工作区干净，无需新建提交。" -ForegroundColor Green
    }

    $Remaining = @(git status --porcelain)
    if ($Remaining.Count -gt 0) {
        Write-Host "`n检测到工作区仍有未提交的修改，已跳过 git pull --rebase 与 git push。" -ForegroundColor Yellow
        return
    }

    $Remotes = @(git remote)
    if ($Remotes.Count -eq 0) {
        Write-Host "`n当前尚未配置远程仓库，已完成本地提交。" -ForegroundColor Yellow
        return
    }

    Write-Host "`n=== 5. 拉取远程更新 (git pull --rebase) ===" -ForegroundColor Cyan
    git pull --rebase
    if ($LASTEXITCODE -ne 0) {
        Write-Host "`ngit pull --rebase 遇到冲突，已停止！请手动解决冲突后再 rebase --continue 和 push。" -ForegroundColor Red
        exit 1
    }

    if ($SkipPush) {
        Write-Host "`n已指定 -SkipPush，跳过推送。" -ForegroundColor Yellow
        return
    }

    Write-Host "`n=== 6. 推送到远程仓库 (git push) ===" -ForegroundColor Cyan
    git push
    if ($LASTEXITCODE -ne 0) {
        throw "git push 失败（首次推送请执行：git push -u origin main）。"
    }

    Write-Host "`n同步完成。" -ForegroundColor Green
}
finally {
    Pop-Location
}
