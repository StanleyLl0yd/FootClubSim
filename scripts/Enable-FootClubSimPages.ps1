# FootClubSim: enable GitHub Pages and publish the existing main branch.
# Requires GitHub CLI (gh) with permission to administer this repository.
[CmdletBinding()]
param(
    [switch]$NoWait
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repo = 'StanleyLl0yd/FootClubSim'
$workflow = 'pages-preview.yml'
$pagesEndpoint = "repos/$repo/pages"
$siteUrl = 'https://stanleyll0yd.github.io/FootClubSim/'

function Find-RequestedRunId([object[]]$runs, [string]$title) {
    $matchingRuns = @($runs | Where-Object { $_.displayTitle -ceq $title })
    if ($matchingRuns.Count -gt 1) { throw "Ambiguous deployment request: $title" }
    if ($matchingRuns.Count -eq 0) { return $null }
    if ($matchingRuns[0].databaseId -notmatch '^[1-9][0-9]*$') {
        throw 'Invalid deployment run ID.'
    }
    return [string]$matchingRuns[0].databaseId
}

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    throw 'GitHub CLI is missing. Install with: winget install --id GitHub.cli -e'
}

& gh auth status
if ($LASTEXITCODE -ne 0) {
    throw 'Authenticate first: gh auth login'
}

& gh repo view $repo --json nameWithOwner -q '.nameWithOwner'
if ($LASTEXITCODE -ne 0) {
    throw "Cannot access $repo with the active GitHub account."
}

# GitHub returns 404 while Pages is disabled. Do not treat that as a fatal error.
$oldPreference = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try {
    $pagesJson = & gh api $pagesEndpoint 2>$null
    $pagesExists = ($LASTEXITCODE -eq 0)
} finally {
    $ErrorActionPreference = $oldPreference
}

if ($pagesExists) {
    $pages = $pagesJson | ConvertFrom-Json
    if ($pages.build_type -ne 'workflow') {
        Write-Host 'Switching existing Pages site to GitHub Actions...'
        & gh api --method PUT $pagesEndpoint -f build_type=workflow
        if ($LASTEXITCODE -ne 0) { throw 'Cannot update GitHub Pages source.' }
    } else {
        Write-Host 'GitHub Pages already uses GitHub Actions.'
    }
} else {
    Write-Host 'Enabling GitHub Pages with GitHub Actions...'
    & gh api --method POST $pagesEndpoint -f build_type=workflow
    if ($LASTEXITCODE -ne 0) {
        throw 'Cannot enable GitHub Pages. Check Settings > Pages and admin access.'
    }
}

$requestId = [Guid]::NewGuid().ToString('N')
$runTitle = "Pages preview $requestId"
Write-Host 'Starting the playable preview deployment from main...'
& gh workflow run $workflow --repo $repo --ref main --raw-field "request_id=$requestId"
if ($LASTEXITCODE -ne 0) {
    throw "Cannot start $workflow. Confirm the workflow is merged into main."
}

if (-not $NoWait) {
    $runId = $null
    for ($attempt = 0; $attempt -lt 12; $attempt++) {
        Start-Sleep -Seconds 5
        $runs = & gh run list --repo $repo --workflow $workflow --event workflow_dispatch --branch main --limit 100 --json databaseId,displayTitle
        if ($LASTEXITCODE -ne 0) { continue }
        $runId = Find-RequestedRunId @(($runs -join [Environment]::NewLine) | ConvertFrom-Json) $runTitle
        if ($runId) { break }
    }
    if (-not $runId) {
        throw "Deployment was requested, but the Actions run was not found. Check https://github.com/$repo/actions/workflows/$workflow"
    }
    & gh run watch $runId --repo $repo --exit-status
    if ($LASTEXITCODE -ne 0) {
        throw "Deployment workflow failed. Inspect https://github.com/$repo/actions/workflows/$workflow"
    }
} else {
    Write-Host "Deployment requested ($requestId); completion has not been verified."
}

Write-Host ''
Write-Host 'Playable Preview URL:'
Write-Host $siteUrl
Write-Host "Workflow: https://github.com/$repo/actions/workflows/$workflow"
Write-Host 'The Pages site is public. Career saves stay in your browser (IndexedDB).'
