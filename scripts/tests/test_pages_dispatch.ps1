#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$tokens = $null
$errors = $null
$file = Join-Path $PSScriptRoot '../Enable-FootClubSimPages.ps1'
$ast = [System.Management.Automation.Language.Parser]::ParseFile($file, [ref]$tokens, [ref]$errors)
if ($errors.Count -ne 0) { throw 'Operator script does not parse.' }
$helpers = @($ast.FindAll({
    param($node)
    $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and
        $node.Name -ceq 'Find-RequestedRunId'
}, $false))
if ($helpers.Count -ne 1) { throw 'Expected a single run-selection helper.' }
. ([scriptblock]::Create($helpers[0].Extent.Text))

$title = 'Pages preview 0123456789abcdef0123456789abcdef'
$old = [pscustomobject]@{ displayTitle = 'Pages preview old'; databaseId = 41 }
$wanted = [pscustomobject]@{ displayTitle = $title; databaseId = 42 }
if ($null -ne (Find-RequestedRunId @($old) $title)) { throw 'Selected an older deployment.' }
if ((Find-RequestedRunId @($old, $wanted) $title) -cne '42') { throw 'Wrong deployment ID.' }
if ($null -ne (Find-RequestedRunId @() $title)) { throw 'Empty listing must not match.' }
foreach ($case in @('duplicate', 'invalid')) {
    $rejected = $false
    try {
        if ($case -eq 'duplicate') {
            $null = Find-RequestedRunId @($wanted, $wanted) $title
        } else {
            $null = Find-RequestedRunId @([pscustomobject]@{ displayTitle = $title; databaseId = 0 }) $title
        }
    } catch {
        if ($_.Exception.Message -notmatch '^(Ambiguous deployment request|Invalid deployment run ID)') { throw }
        $rejected = $true
    }
    if (-not $rejected) { throw "Accepted $case deployment." }
}
Write-Host 'PASS: deployment request correlation (isolated function only)'
