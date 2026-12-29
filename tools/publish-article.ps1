param(
    [Parameter(Mandatory=$true)]
    [string[]]$Files,

    [string]$Message = "Publish travel article"
)

$ErrorActionPreference = "Stop"

# 1. Repository and branch checks
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

Write-Host "`n========== REPOSITORY CHECK ==========" -ForegroundColor Cyan

$branch = git branch --show-current
if ($LASTEXITCODE -ne 0 -or $branch -ne "master") {
    throw "当前分支不是 master，停止发布。"
}

# Prevent accidentally mixing previously staged changes
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
    throw "Git 暂存区已有其他文件。请先处理已有暂存内容，再运行发布脚本。"
}

# 2. Check specified files
Write-Host "`n========== INPUT FILE CHECK ==========" -ForegroundColor Cyan

foreach ($file in $Files) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
        throw "指定文件不存在：$file"
    }

    Write-Host "PASS: $file" -ForegroundColor Green
}

# 3. Check merge conflicts
$conflicts = git diff --name-only --diff-filter=U
if ($LASTEXITCODE -ne 0) {
    throw "Git 冲突检查失败。"
}
if ($conflicts) {
    throw "发现未解决的 Git 合并冲突，停止发布。"
}

# 4. Automatically synchronize all article listings
Write-Host "`n========== SYNCHRONIZE ARTICLE LISTINGS ==========" -ForegroundColor Cyan

node ".\tools\build-article-listings.mjs"
if ($LASTEXITCODE -ne 0) {
    throw "文章列表同步失败，停止发布。"
}

# 5. Build website
Write-Host "`n========== ASTRO BUILD CHECK ==========" -ForegroundColor Cyan

npm run build
if ($LASTEXITCODE -ne 0) {
    throw "网站构建失败，停止发布。"
}

# 6. Prepare all 11 generated listing pages
$listingFiles = @(
    "public\travel-articles\index.html",
    "public\travel-articles\itineraries\index.html",
    "public\travel-articles\itineraries\all\index.html",
    "public\travel-articles\seasonal-travel\index.html",
    "public\travel-articles\seasonal-travel\all\index.html",
    "public\travel-articles\travel-planning\index.html",
    "public\travel-articles\travel-planning\all\index.html",
    "public\travel-articles\culture-history\index.html",
    "public\travel-articles\culture-history\all\index.html",
    "public\travel-articles\food-culture\index.html",
    "public\travel-articles\food-culture\all\index.html"
)

foreach ($file in $listingFiles) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
        throw "生成的列表页面不存在：$file"
    }
}

# 7. Stage only specified files and generated listing pages
Write-Host "`n========== STAGE FILES ==========" -ForegroundColor Cyan

$stageFiles = @($Files) + @($listingFiles)
$stageFiles = @($stageFiles | Select-Object -Unique)

git add -- $stageFiles
if ($LASTEXITCODE -ne 0) {
    throw "Git 暂存失败。"
}

Write-Host "`n========== FILES TO BE COMMITTED ==========" -ForegroundColor Cyan
git diff --cached --name-only

if ($LASTEXITCODE -ne 0) {
    throw "无法读取暂存文件清单。"
}

Write-Host "`n========== CONFIRM PUBLISH ==========" -ForegroundColor Yellow
Write-Host "只有输入 YES 才会提交并推送到 GitHub。" -ForegroundColor Yellow

$confirmation = Read-Host "输入 YES 确认发布，其他输入取消"

if ($confirmation -cne "YES") {
    git restore --staged -- $stageFiles
    if ($LASTEXITCODE -ne 0) {
        throw "取消发布后，撤销暂存操作失败。请检查 Git 状态。"
    }

    Write-Host "已取消发布。没有提交或推送。" -ForegroundColor Yellow
    exit 0
}

# 8. Commit
Write-Host "`n========== GIT COMMIT ==========" -ForegroundColor Cyan

git commit -m $Message
if ($LASTEXITCODE -ne 0) {
    throw "Git commit 失败。"
}

# 9. Push
Write-Host "`n========== GIT PUSH ==========" -ForegroundColor Cyan

git push origin master
if ($LASTEXITCODE -ne 0) {
    throw "Git push 失败。请检查网络和远程仓库状态。"
}

Write-Host "`nPUBLISH COMPLETED." -ForegroundColor Green
Write-Host "文章列表、栏目页面和网站构建均已完成检查。" -ForegroundColor Green
