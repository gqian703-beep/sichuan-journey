param(
    [Parameter(Mandatory=$true)]
    [string]$ArticleFile,

    [Parameter(Mandatory=$true)]
    [string]$Date
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Split-Path -Parent $PSScriptRoot)).Path
Set-Location $repoRoot

Write-Host "`n========== REPOSITORY CHECK ==========" -ForegroundColor Cyan

$branch = git branch --show-current
if ($LASTEXITCODE -ne 0 -or $branch -ne "master") {
    throw "当前分支不是 master，停止。"
}

git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
    throw "Git 暂存区不为空，停止。"
}

if ([string]::IsNullOrWhiteSpace($Date)) {
    throw "必须提供文章发布日期，格式 YYYY-MM-DD。"
}

if (!(Test-Path -LiteralPath $ArticleFile -PathType Leaf)) {
    throw "文章文件不存在：$ArticleFile"
}

$ArticleFile = (Resolve-Path -LiteralPath $ArticleFile).Path
$repoPrefix = $repoRoot.TrimEnd('\') + '\'

if (!$ArticleFile.StartsWith(
    $repoPrefix,
    [System.StringComparison]::OrdinalIgnoreCase
)) {
    throw "文章文件必须位于当前项目目录内。"
}

# Compatible with Windows PowerShell 5.1.
$relativeArticle = $ArticleFile.Substring($repoPrefix.Length)
$parts = $relativeArticle -split '[\\/]'

if (
    $parts.Count -ne 5 -or
    $parts[0] -ne "public" -or
    $parts[1] -ne "travel-articles" -or
    $parts[4] -ne "index.html"
) {
    throw "文章路径必须是 public/travel-articles/<category>/<slug>/index.html"
}

$category = $parts[2]
$slug = $parts[3]
$url = "/travel-articles/$category/$slug/"

$allowedCategories = @(
    "itineraries",
    "seasonal-travel",
    "travel-planning",
    "culture-history",
    "food-culture"
)

if ($allowedCategories -notcontains $category) {
    throw "未知文章分类：$category"
}

if ($slug -notmatch '^[a-z0-9]+(?:-[a-z0-9]+)*$') {
    throw "文章 slug 必须使用小写字母、数字和连字符。"
}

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

$dataFile = "public\data\articles.json"

# Snapshot existing local work before changing anything.
$snapshots = @{}

foreach ($file in (@($dataFile) + $listingFiles)) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) {
        throw "必要文件不存在：$file"
    }

    $fullPath = Join-Path $repoRoot $file
    $snapshots[$file] = [System.IO.File]::ReadAllBytes($fullPath)
}

try {
    Write-Host "`n========== REGISTER ARTICLE ==========" -ForegroundColor Cyan

    node ".\tools\register-article.mjs" `
        --file $ArticleFile `
        --date $Date

    if ($LASTEXITCODE -ne 0) {
        throw "文章登记失败。"
    }

    Write-Host "`n========== GENERATE ARTICLE LISTINGS ==========" -ForegroundColor Cyan

    node ".\tools\build-article-listings.mjs"

    if ($LASTEXITCODE -ne 0) {
        throw "列表生成失败。"
    }

    # Restore all unrelated category pages exactly as they were.
    foreach ($file in $listingFiles) {
        $normalized = $file.Replace('\','/')
        $isMain = $normalized -eq "public/travel-articles/index.html"
        $isTargetCategory = $normalized -like "public/travel-articles/$category/*"

        if (!$isMain -and !$isTargetCategory) {
            [System.IO.File]::WriteAllBytes(
                (Join-Path $repoRoot $file),
                $snapshots[$file]
            )
        }
    }

    Write-Host "`n========== VERIFY ARTICLE REGISTRATION ==========" -ForegroundColor Cyan


    & node ".\tools\verify-article-registration.mjs" $category $slug $Date

    if ($LASTEXITCODE -ne 0) {
        throw "文章登记验证失败。"
    }
    Write-Host "`n========== ASTRO BUILD ==========" -ForegroundColor Cyan

    npm run build

    if ($LASTEXITCODE -ne 0) {
        throw "Astro build failed."
    }

    Write-Host "`nLOCAL ARTICLE SYNC PASSED." -ForegroundColor Green
    Write-Host "Category: $category"
    Write-Host "Slug: $slug"
    Write-Host "Date: $Date"
    Write-Host "Article URL: $url"
    Write-Host "没有执行 Git add、commit、push 或部署。" -ForegroundColor Green
}
catch {
    Write-Host "`nERROR: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "正在恢复本次运行前的 JSON 和列表文件..." -ForegroundColor Yellow

    foreach ($file in $snapshots.Keys) {
        [System.IO.File]::WriteAllBytes(
            (Join-Path $repoRoot $file),
            $snapshots[$file]
        )
    }

    throw "自动发布准备失败；本次 JSON 和列表文件已恢复。文章 HTML 未修改。"
}
