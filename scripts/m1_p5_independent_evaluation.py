"""One-shot independent synthetic cohort verification; no external results read."""
import hashlib
import json
import math
import os
from pathlib import Path
import re
import statistics
import subprocess
import sys
from urllib.parse import urlsplit

FREEZE = "data/research/m1-p5-independent-freeze.json"
WORKFLOW = ".github/workflows/m1-p5-independent-evaluation.yml"
EVALUATOR = "scripts/m1_p5_independent_evaluation.py"
RUNNER = "scripts/m1-v188-season-diversity.mjs"
ENGINE_PATHS = ("src", "package.json", "package-lock.json", "tsconfig.json", RUNNER)
PIN_PATHS = (*ENGINE_PATHS, WORKFLOW, EVALUATOR)
SEEDS = [200000001 + 30 * i for i in range(48)]
PROFILE = {"medicalPolicyVersion": 5, "specialGoalSourceVersion": 2,
           "fixtureCalendarPolicyVersion": 2}
CATALOG = {"catalogId": "liga-prikolov-preview", "catalogVersion": "1-seed-2026"}
METRICS = ("goals", "openPlayGoals", "penaltiesTaken", "penaltyGoals",
           "ownGoalsFor", "shots", "shotsOnTarget", "openPlayXgMilli",
           "cautions", "straightReds", "secondYellowDismissals",
           "fictionalInjuryWithdrawals")
OUTCOMES = ("matches", "homeWins", "draws", "awayWins", "scorelessDraws",
            "homeGoals", "awayGoals")
SHA = re.compile(r"[0-9a-f]{40}")
DIGEST = re.compile(r"[0-9a-f]{64}")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "duplicate JSON key")
        result[key] = value
    return result


def reject_constant(value):
    raise ValueError("nonfinite JSON constant: " + value)


def load(path):
    with Path(path).open("rb") as source:
        raw = source.read(4_000_001)
    require(len(raw) <= 4_000_000, "oversized input")
    return (json.loads(raw, object_pairs_hook=unique_object,
                       parse_constant=reject_constant),
            hashlib.sha256(raw).hexdigest())


def https_url(value):
    return (isinstance(value, str) and len(value) <= 2048
            and urlsplit(value).scheme == "https"
            and bool(urlsplit(value).hostname)
            and urlsplit(value).username is None
            and urlsplit(value).password is None)


def validate_manifest(freeze):
    require(isinstance(freeze, dict) and set(freeze) == {
        "schemaVersion", "engineMainSha", "objects", "catalog", "profile",
        "seeds", "goalRelativeTolerance", "previouslyExposedSeasons", "reference",
    }, "wrong freeze shape")
    require(type(freeze["schemaVersion"]) is int and freeze["schemaVersion"] == 1,
            "wrong freeze version")
    require(isinstance(freeze["engineMainSha"], str)
            and SHA.fullmatch(freeze["engineMainSha"]), "bad engine commit")
    pins = freeze["objects"]
    require(isinstance(pins, dict) and set(pins) == set(PIN_PATHS)
            and all(isinstance(v, str) and SHA.fullmatch(v) for v in pins.values()),
            "incomplete source pins")
    require(freeze["catalog"] == CATALOG and freeze["profile"] == PROFILE,
            "wrong playable source")
    require(freeze["seeds"] == SEEDS, "wrong independent seed plan")
    require(freeze["goalRelativeTolerance"] == 0.20, "changed goal tolerance")
    require(freeze["previouslyExposedSeasons"] == ["2022/23", "2023/24", "2024/25", "2025/26"],
            "prior exposure must be disclosed")
    ref = freeze["reference"]
    require(isinstance(ref, dict) and set(ref) == {
        "season", "competition", "fixtureCount", "metric", "sourceUrls",
        "rightsReview", "priorExposureReview", "observationCutoff",
    }, "wrong reference metadata (no numerical outcomes before freeze)")
    require(isinstance(ref["season"], str) and re.fullmatch(r"20\d\d/\d\d", ref["season"])
            and ref["season"] not in freeze["previouslyExposedSeasons"],
            "previously exposed or invalid reference season")
    require(ref["competition"] == "RPL" and ref["fixtureCount"] == 240
            and ref["metric"] == "all-type-credited-goals", "wrong reference population")
    urls = ref["sourceUrls"]
    require(isinstance(urls, list) and len(urls) == 2 and all(https_url(v) for v in urls)
            and urlsplit(urls[0]).hostname != urlsplit(urls[1]).hostname,
            "two separately attributed publisher sources required")
    for key in ("rightsReview", "priorExposureReview"):
        require(isinstance(ref[key], str) and len(ref[key].strip()) >= 40,
                "missing written review: " + key)
    require(isinstance(ref["observationCutoff"], str)
            and re.fullmatch(r"\d{4}-\d{2}-\d{2}", ref["observationCutoff"]),
            "missing reference cutoff")


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def preflight(freeze):
    validate_manifest(freeze)
    require(os.environ.get("GITHUB_EVENT_NAME") == "push"
            and os.environ.get("GITHUB_REF") == "refs/heads/main"
            and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
            and os.environ.get("EXPECTED_REF_PROTECTED") == "true",
            "only first protected-main freeze introduction may run")
    require(git("rev-parse", "HEAD") == os.environ.get("GITHUB_SHA"),
            "checkout differs from execution commit")
    require(len(git("rev-list", "--parents", "-n", "1", "HEAD").split()) == 2,
            "expected one-parent protected squash")
    require(not git("log", "--full-history", "--format=%H", "HEAD^", "--", FREEZE),
            "freeze already existed in protected history")
    gates, _ = load("data/m1-p3-p5-closure-gates.json")
    by_id = {g["id"]: g for g in gates["blocks"]}
    gate = by_id["P5-2"]
    require(by_id["P5-3"]["state"] == "open"
            and all(by_id[g]["state"] == "accepted" for g in gate["dependsOn"]),
            "independent evaluation prerequisites not satisfied")
    require(gate["state"] == "accepted"
            and gate["verification"]["exactMainSha"] == freeze["engineMainSha"],
            "P5-2 is not accepted on the frozen source")
    engine = freeze["engineMainSha"]
    require(subprocess.run(["git", "merge-base", "--is-ancestor", engine, "HEAD"],
                           check=False).returncode == 0, "engine is not an ancestor")
    for path, sha in freeze["objects"].items():
        require(git("rev-parse", "HEAD:" + path) == sha, "changed freeze input: " + path)
        if path in ENGINE_PATHS:
            require(git("rev-parse", engine + ":" + path) == sha,
                    "changed accepted engine input: " + path)


def count(value):
    require(type(value) is int and 0 <= value <= 1_000_000_000, "bad event count")
    return value


def validate_shard(shard, index):
    expected = SEEDS[4 * index:4 * index + 4]
    require(all(shard.get(k) == v for k, v in {**PROFILE, **CATALOG}.items()),
            "shard source mismatch")
    require(shard.get("sampleSize") == 4 and shard.get("seeds") == expected
            and shard.get("uniqueResultDigests") == 4, "shard seed mismatch")
    require(shard.get("refereeEventAuthorityAuthenticated") is False
            and shard.get("independentExternalRateComparison") is False,
            "shard provenance mismatch")
    results = shard["results"]
    require(isinstance(results, list) and len(results) == 4, "incomplete shard")
    for seed, row in zip(expected, results, strict=True):
        require(row["seed"] == seed and row["fixtureCount"] == 240
                and isinstance(row["finalTableHash"], str)
                and DIGEST.fullmatch(row["finalTableHash"]), "bad career identity")
        totals = {k: count(row["eventTotals"][k]) for k in METRICS}
        outcome = {k: count(row["outcomeTotals"][k]) for k in OUTCOMES}
        require(totals["goals"] == row["totalGoals"] ==
                totals["openPlayGoals"] + totals["penaltyGoals"] + totals["ownGoalsFor"]
                and totals["penaltyGoals"] <= totals["penaltiesTaken"]
                and totals["shotsOnTarget"] <= totals["shots"], "bad event census")
        require(outcome["matches"] == 240
                and outcome["homeWins"] + outcome["draws"] + outcome["awayWins"] == 240
                and outcome["scorelessDraws"] <= outcome["draws"]
                and outcome["homeGoals"] + outcome["awayGoals"] == totals["goals"],
                "bad outcome census")
        ranks = row["ranks"]
        require(len(ranks) == 16 and len({r["clubId"] for r in ranks}) == 16
                and all(sum(count(r[k]) for k in ("wins", "draws", "losses")) == 30
                        and count(r["points"]) == 3*r["wins"] + r["draws"] for r in ranks)
                and sum(r["wins"] for r in ranks) == 240 - outcome["draws"]
                and sum(r["losses"] for r in ranks) == 240 - outcome["draws"]
                and sum(r["draws"] for r in ranks) == 2*outcome["draws"]
                and sum(count(r["goalsFor"]) for r in ranks) == totals["goals"]
                and sum(r["goalDifference"] for r in ranks) == 0,
                "unbalanced career")
    return results


def summarize(values):
    mean = statistics.mean(values)
    margin = 2.012 * statistics.stdev(values) / math.sqrt(len(values))
    return {"mean": round(mean, 3), "careerCluster95Interval":
            [round(max(0, mean-margin), 3), round(mean+margin, 3)],
            "min": min(values), "max": max(values)}


def aggregate(freeze, freeze_hash, root):
    validate_manifest(freeze)
    rows, hashes, runtimes = [], {}, set()
    for index in range(12):
        folder = root / f"independent-evaluation-shard-{index}"
        shard, digest = load(folder / "cohort.json")
        hashes[str(index)] = digest
        runtime = (folder / "node-version.txt").read_text().strip()
        require(re.fullmatch(r"v24\.\d+\.\d+", runtime), "wrong Node version")
        runtimes.add(runtime)
        rows.extend(validate_shard(shard, index))
    require(len(rows) == 48 and len({r["finalTableHash"] for r in rows}) == 48,
            "duplicate fixture-scoreline digest")
    require(len(runtimes) == 1, "inconsistent Node runtime")
    return {
        "status": "INDEPENDENT_SYNTHETIC_COHORT_ONLY_NOT_P5_3_ACCEPTED",
        "engineMainSha": freeze["engineMainSha"], "executionCommit": git("rev-parse", "HEAD"),
        "workflowRunId": os.environ.get("GITHUB_RUN_ID"), "nodeVersion": next(iter(runtimes)),
        "sourcePins": freeze["objects"], "freezeSha256": freeze_hash, "shardSha256": hashes,
        "careerSeeds": SEEDS, "careerClusters": 48, "fixtureOutputs": 11520,
        "fixtureScorelineDigests": {str(r["seed"]): r["finalTableHash"] for r in rows},
        "metrics": {k: summarize([r["eventTotals"][k] for r in rows]) for k in METRICS},
        "outcomes": {k: summarize([r["outcomeTotals"][k] for r in rows]) for k in OUTCOMES},
        "comparableMetric": "goals", "excludedMetrics": [k for k in METRICS if k != "goals"]
        + list(OUTCOMES), "goalRelativeTolerance": freeze["goalRelativeTolerance"],
        "externalReferenceRead": False, "referenceMetadata": freeze["reference"],
        "previouslyExposedSeasons": freeze["previouslyExposedSeasons"],
    }


def main():
    freeze, digest = load(FREEZE)
    preflight(freeze)
    if sys.argv[1:] == ["preflight"]:
        print("PASS: first protected-main independent evaluation freeze", digest)
    elif sys.argv[1:] == ["aggregate"]:
        report = aggregate(freeze, digest, Path("independent-shards"))
        output = Path("independent-summary.json")
        output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print("M1_P5_INDEPENDENT_SUMMARY_SHA256", hashlib.sha256(output.read_bytes()).hexdigest())
        print("M1_P5_INDEPENDENT_COHORT", json.dumps(report, ensure_ascii=True))
    else:
        raise ValueError("expected preflight or aggregate")


if __name__ == "__main__":
    main()
