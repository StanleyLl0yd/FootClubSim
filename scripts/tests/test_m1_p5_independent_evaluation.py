"""Synthetic tests; no real holdout data or independent simulation is run."""
import copy
import json
import os
from unittest.mock import patch
from pathlib import Path
import sys
import tempfile
import subprocess
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import m1_p5_independent_evaluation as evaluation  # noqa: E402


def manifest():
    return {
        "schemaVersion": 1, "engineMainSha": "a"*40,
        "objects": {p: "b"*40 for p in evaluation.PIN_PATHS},
        "catalog": evaluation.CATALOG.copy(), "profile": evaluation.PROFILE.copy(),
        "seeds": evaluation.SEEDS.copy(), "goalRelativeTolerance": 0.20,
        "previouslyExposedSeasons": ["2022/23", "2023/24", "2024/25", "2025/26"],
        "reference": {
            "season": "2021/22", "competition": "RPL", "fixtureCount": 240,
            "metric": "all-type-credited-goals",
            "sourceUrls": ["https://example.com/test", "https://example.org/test"],
            "rightsReview": "Synthetic fixture metadata; no real reference is used in this test.",
            "priorExposureReview": "Synthetic fixture metadata; not an actual independence review.",
            "observationCutoff": "2026-11-30",
        },
    }


def shard():
    results = []
    for i, seed in enumerate(evaluation.SEEDS[:4]):
        totals = dict.fromkeys(evaluation.METRICS, 0)
        # Artificial all-draw, scoreless season for arithmetic validation only.
        results.append({
            "seed": seed, "fixtureCount": 240, "finalTableHash": f"{i:064x}",
            "totalGoals": 0, "eventTotals": totals,
            "outcomeTotals": {"matches": 240, "homeWins": 0, "draws": 240,
                              "awayWins": 0, "scorelessDraws": 240,
                              "homeGoals": 0, "awayGoals": 0},
            "ranks": [{"clubId": str(c), "wins": 0, "draws": 30, "losses": 0,
                       "points": 30, "goalsFor": 0, "goalDifference": 0}
                      for c in range(16)],
        })
    return {
        **evaluation.CATALOG, **evaluation.PROFILE, "sampleSize": 4,
        "seeds": evaluation.SEEDS[:4], "uniqueResultDigests": 4, "results": results,
        "refereeEventAuthorityAuthenticated": False,
        "independentExternalRateComparison": False,
    }


class IndependentEvaluationTests(unittest.TestCase):
    def test_frozen_manifest(self):
        evaluation.validate_manifest(manifest())
        self.assertFalse(set(evaluation.SEEDS) & {11 + 30*i for i in range(48)})
        self.assertEqual(len(set(evaluation.SEEDS)), 48)

    def test_no_posthoc_or_exposed_reference(self):
        mutations = [
            lambda m: m.update(goalRelativeTolerance=0.21),
            lambda m: m["seeds"].__setitem__(0, 11),
            lambda m: m["objects"].pop("src"),
            lambda m: m["reference"].update(season="2024/25"),
            lambda m: m["reference"].update(season="2022/23"),
            lambda m: m["previouslyExposedSeasons"].remove("2022/23"),
            lambda m: m["reference"].update(goals=600),
            lambda m: m["reference"].update(sourceUrls=["https://example.com/a",
                                                        "https://example.com/b"]),
        ]
        for mutate in mutations:
            value = manifest()
            mutate(value)
            with self.assertRaises(ValueError):
                evaluation.validate_manifest(value)

    def test_shard_positive_and_negative(self):
        evaluation.validate_shard(shard(), 0)
        mutations = [
            lambda s: s.update(medicalPolicyVersion=6),
            lambda s: s["results"][0].update(seed=11),
            lambda s: s["results"][0]["eventTotals"].update(goals=1),
            lambda s: s["results"][0]["outcomeTotals"].update(draws=239),
            lambda s: s["results"][0]["ranks"][0].update(draws=29),
            lambda s: s["results"][0]["eventTotals"].update(shots=True),
        ]
        for mutate in mutations:
            value = copy.deepcopy(shard())
            mutate(value)
            with self.assertRaises(ValueError):
                evaluation.validate_shard(value, 0)

    def test_preflight_refuses_rerun_and_prior_freeze_history(self):
        env = {"GITHUB_EVENT_NAME": "push", "GITHUB_REF": "refs/heads/main",
               "GITHUB_RUN_ATTEMPT": "2", "EXPECTED_REF_PROTECTED": "true",
               "GITHUB_SHA": "a"*40}
        with patch.dict(os.environ, env, clear=True), patch.object(evaluation, "git") as git:
            with self.assertRaisesRegex(ValueError, "first protected-main"):
                evaluation.preflight(manifest())
            git.assert_not_called()
        env["GITHUB_RUN_ATTEMPT"] = "1"
        with patch.dict(os.environ, env, clear=True), patch.object(
                evaluation, "git", side_effect=["a"*40, "a"*40+" "+"b"*40, "c"*40]) as git:
            with self.assertRaisesRegex(ValueError, "freeze already existed"):
                evaluation.preflight(manifest())
            git.assert_called_with("log", "--full-history", "--format=%H", "HEAD^",
                                   "--", evaluation.FREEZE)

    def test_complete_cross_shard_aggregation(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for index in range(12):
                folder = root / f"independent-evaluation-shard-{index}"
                folder.mkdir()
                value = shard()
                seeds = evaluation.SEEDS[4*index:4*index+4]
                value["seeds"] = seeds
                for i, (row, seed) in enumerate(zip(value["results"], seeds, strict=True)):
                    row["seed"] = seed
                    row["finalTableHash"] = f"{4*index+i:064x}"
                (folder / "cohort.json").write_text(json.dumps(value), encoding="utf-8")
                (folder / "node-version.txt").write_text("v24.1.0\n", encoding="utf-8")
            with patch.object(evaluation, "git", return_value="a"*40):
                report = evaluation.aggregate(manifest(), "c"*64, root)
                self.assertEqual(report["careerSeeds"], evaluation.SEEDS)
                self.assertEqual(report["careerClusters"], 48)
                self.assertEqual(report["fixtureOutputs"], 11520)
                self.assertEqual(len(report["shardSha256"]), 12)
                self.assertEqual(len(report["fixtureScorelineDigests"]), 48)
                self.assertEqual(report["metrics"]["goals"]["mean"], 0)
                self.assertFalse(report["externalReferenceRead"])
                last = root / "independent-evaluation-shard-11"
                value = json.loads((last / "cohort.json").read_text())
                value["results"][0]["finalTableHash"] = "0"*64
                (last / "cohort.json").write_text(json.dumps(value), encoding="utf-8")
                with self.assertRaisesRegex(ValueError, "duplicate fixture-scoreline digest"):
                    evaluation.aggregate(manifest(), "c"*64, root)
                value["results"][0]["finalTableHash"] = f"{44:064x}"
                (last / "cohort.json").write_text(json.dumps(value), encoding="utf-8")
                (last / "node-version.txt").write_text("v24.2.0\n", encoding="utf-8")
                with self.assertRaisesRegex(ValueError, "inconsistent Node runtime"):
                    evaluation.aggregate(manifest(), "c"*64, root)
                (last / "cohort.json").unlink()
                with self.assertRaises(FileNotFoundError):
                    evaluation.aggregate(manifest(), "c"*64, root)

    def test_successful_preflight_real_git_and_changed_pin(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            previous = Path.cwd()
            try:
                os.chdir(root)
                def commit(message):
                    subprocess.run(["git", "add", "."], check=True)
                    subprocess.run(["git", "commit", "-qm", message], check=True)
                    return evaluation.git("rev-parse", "HEAD")

                subprocess.run(["git", "init", "-q"], check=True)
                subprocess.run(["git", "config", "user.name", "Synthetic test"], check=True)
                subprocess.run(["git", "config", "user.email", "test@example.invalid"], check=True)
                subprocess.run(["git", "config", "commit.gpgsign", "false"], check=True)
                for path in evaluation.PIN_PATHS:
                    target = Path(path) / "fixture.ts" if path == "src" else Path(path)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_text("synthetic fixture\n", encoding="utf-8")
                engine = commit("synthetic engine")
                freeze = manifest()
                freeze["engineMainSha"] = engine
                freeze["objects"] = {
                    path: evaluation.git("rev-parse", "HEAD:" + path)
                    for path in evaluation.PIN_PATHS
                }
                gates = Path("data/m1-p3-p5-closure-gates.json")
                gates.parent.mkdir(parents=True, exist_ok=True)
                dependencies = ["P3-1", "P3-2", "P3-3", "P3-4", "P5-1"]
                gates.write_text(json.dumps({"blocks": [
                    *[{"id": gate, "state": "accepted"} for gate in dependencies],
                    {"id": "P5-2", "state": "accepted", "dependsOn": dependencies,
                     "verification": {"exactMainSha": engine}},
                    {"id": "P5-3", "state": "open"},
                ]}), encoding="utf-8")
                commit("synthetic acceptance")
                path = Path(evaluation.FREEZE)
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(json.dumps(freeze), encoding="utf-8")
                head = commit("first synthetic freeze")
                env = {"GITHUB_EVENT_NAME": "push", "GITHUB_REF": "refs/heads/main",
                       "GITHUB_RUN_ATTEMPT": "1", "EXPECTED_REF_PROTECTED": "true",
                       "GITHUB_SHA": head}
                with patch.dict(os.environ, env):
                    evaluation.preflight(freeze)
                    changed = copy.deepcopy(freeze)
                    changed["objects"]["src"] = "0"*40
                    with self.assertRaisesRegex(ValueError, "changed freeze input"):
                        evaluation.preflight(changed)
                    os.environ["GITHUB_RUN_ATTEMPT"] = "2"
                    with self.assertRaisesRegex(ValueError, "first protected-main"):
                        evaluation.preflight(freeze)
                path.write_text(json.dumps(freeze, indent=2), encoding="utf-8")
                next_head = commit("attempt second freeze")
                with patch.dict(os.environ, {**env, "GITHUB_SHA": next_head}):
                    with self.assertRaisesRegex(ValueError, "freeze already existed"):
                        evaluation.preflight(freeze)
            finally:
                os.chdir(previous)

    def test_cluster_summary(self):
        self.assertEqual(evaluation.summarize([5]*48),
                         {"mean": 5, "careerCluster95Interval": [5, 5],
                          "min": 5, "max": 5})
