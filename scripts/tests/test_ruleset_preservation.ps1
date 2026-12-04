#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$tokens = $null
$errors = $null
$file = Join-Path $PSScriptRoot '../configure-github-rules.ps1'
$ast = [System.Management.Automation.Language.Parser]::ParseFile($file, [ref]$tokens, [ref]$errors)
if ($errors.Count -ne 0) { throw 'Operator script does not parse.' }
foreach ($name in @('Fingerprint', 'Assert-MainUnchanged', 'Find-CompatibleRule', 'Ensure-Rule')) {
    $helpers = @($ast.FindAll({
        param($node)
        $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and
            $node.Name -ceq $name
    }, $false))
    if ($helpers.Count -ne 1) { throw "Expected a single helper: $name" }
    . ([scriptblock]::Create($helpers[0].Extent.Text))
}

$repo = 'example/repository'
$sha = 'a' * 40
$script:mockMainSha = $sha
$script:mockAdmin = $true
$spec = [ordered]@{
    name = 'Main branch protection'; target = 'branch'; enforcement = 'active'
    bypass_actors = @()
    conditions = @{ ref_name = @{ include = @('~DEFAULT_BRANCH'); exclude = @() } }
    rules = @(
        @{ type = 'required_status_checks'; parameters = @{
            strict_required_status_checks_policy = $true
            do_not_enforce_on_create = $false
            required_status_checks = @(@{ context = 'CI'; integration_id = 15368 })
        } }
    )
}
$script:mockListing = @([pscustomobject]@{ name = $spec.name; target = 'branch'; id = 42 })
$script:mockExisting = ConvertFrom-Json (ConvertTo-Json -InputObject $spec -Depth 40)
$script:mockExisting | Add-Member -NotePropertyName id -NotePropertyValue 42
$script:mockExisting | Add-Member -NotePropertyName source_type -NotePropertyValue 'Repository'
$script:mockExisting | Add-Member -NotePropertyName source -NotePropertyValue $repo

function Invoke-Api([string]$path, [string]$method = 'GET', [object]$data = $null) {
    if ($method -cne 'GET') { throw "Unexpected administrative write in isolated test: $method $path" }
    switch ($path) {
        "repos/$repo" { return @{ permissions = @{ admin = $script:mockAdmin }; default_branch = 'main' } }
        "repos/$repo/branches/main" { return @{ commit = @{ sha = $script:mockMainSha } } }
        "repos/$repo/rulesets?per_page=100" { return $script:mockListing }
        "repos/$repo/rulesets/42" { return $script:mockExisting }
        default { throw "Unexpected mock API path: $path" }
    }
}

Ensure-Rule $spec
$script:mockExisting.rules[0].parameters.required_status_checks +=
    [pscustomobject]@{ context = 'Stricter additional check'; integration_id = 15368 }
$rejected = $false
try { Ensure-Rule $spec } catch {
    if ($_.Exception.Message -notlike 'Existing ruleset differs:*') { throw }
    $rejected = $true
}
if (-not $rejected) { throw 'Stricter existing ruleset was accepted for replacement.' }
$script:mockMainSha = 'b' * 40
$rejected = $false
try { Assert-MainUnchanged } catch {
    if ($_.Exception.Message -notlike 'Repository authorization,*') { throw }
    $rejected = $true
}
if (-not $rejected) { throw 'Stale main revision was accepted.' }
$script:mockMainSha = $sha
$script:mockAdmin = $false
$rejected = $false
try { Assert-MainUnchanged } catch {
    if ($_.Exception.Message -notlike 'Repository authorization,*') { throw }
    $rejected = $true
}
if (-not $rejected) { throw 'Revoked administrative permission was accepted.' }
$script:mockListing = @(1..100 | ForEach-Object { @{ name = "Other $_" } })
$rejected = $false
try { $null = Find-CompatibleRule $spec } catch {
    if ($_.Exception.Message -notlike 'Ruleset listing may be incomplete*') { throw }
    $rejected = $true
}
if (-not $rejected) { throw 'Possibly incomplete ruleset listing was accepted.' }
Write-Host 'PASS: existing rulesets preserved, stale revision and incomplete listing rejected (mock API only)'
