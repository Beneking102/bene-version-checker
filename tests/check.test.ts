import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { findFix, mergeAliases, toEntry, type OsvRecord } from "../src/lib/advisory.ts";
import { inGroups, loadAdvisories, loadEntries, lookUp, suggest, type Lookup } from "../src/lib/check.ts";
import type { Ecosystem } from "../src/lib/ecosystems.ts";

interface World {
  /** Release dates per version, per "system/name". */
  packages?: Record<string, Record<string, string | null>>;
  /** Advisory ids per "name@version". */
  affected?: Record<string, string[]>;
  records?: Record<string, OsvRecord>;
  status?: Record<string, number>;
}

function answer(world: World) {
  const seen: string[] = [];
  mock.method(globalThis, "fetch", async (input: string, init: { body?: string } = {}) => {
    const url = new URL(input);
    seen.push(`${url.host}${url.pathname}`);
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
    const status = world.status?.[url.host];
    if (status) return json({}, status);
    if (url.host === "api.deps.dev") {
      const [, , , system, , name] = url.pathname.split("/");
      const versions = world.packages?.[`${system}/${decodeURIComponent(name!)}`];
      if (!versions) return json(null, 404);
      return json({ versions: Object.entries(versions).map(([version, publishedAt], i, all) => ({ versionKey: { version }, publishedAt, isDefault: i === all.length - 1 })) });
    }
    if (url.pathname === "/v1/querybatch") {
      const { queries } = JSON.parse(init.body!) as { queries: Array<{ package: { name: string }; version: string }> };
      return json({ results: queries.map((query) => ({ vulns: world.affected?.[`${query.package.name}@${query.version}`]?.map((id) => ({ id })) })) });
    }
    if (url.pathname === "/v1/query") return json({ vulns: Object.values(world.records ?? {}) });
    const record = world.records?.[decodeURIComponent(url.pathname.split("/").at(-1)!)];
    return record ? json(record) : json({}, 404);
  });
  return seen;
}

const record = (id: string, extra: Partial<OsvRecord> = {}): OsvRecord => ({ id, summary: id, ...extra });

type Found = Extract<Lookup, { found: true }>;
const complete = async ({ history }: Found) => new Map((await Promise.all(inGroups(history).map((group) => loadAdvisories(history, group)))).flatMap((map) => [...map]));
const entriesOf = ({ history, advisories }: Found, version: string) => loadEntries(history, version, advisories.get(version)!);

afterEach(() => mock.restoreAll());

describe("lookup", () => {
  const packages = { "npm/demo": { "1.0.0": "2020-01-01", "1.1.0": "2021-01-01", "1.2.0": "2022-01-01", "2.0.0-beta.1": "2022-06-01", "2.0.0": "2023-01-01" } };

  it("finds the affected releases and the closest one without problems", async () => {
    answer({ packages, affected: { "demo@1.0.0": ["GHSA-1"], "demo@1.1.0": ["GHSA-1"] } });
    const lookup = await lookUp({ ecosystem: "npm", name: "demo", version: "1.0.0" });
    assert.ok(lookup.found);
    assert.deepEqual(lookup.history.shown.map((release) => release.version), ["1.0.0", "1.1.0", "1.2.0", "2.0.0"]);
    assert.deepEqual([...lookup.advisories.keys()], ["1.0.0"]);
    assert.deepEqual(suggest(lookup.history, await complete(lookup), "1.0.0"), { version: "1.2.0", breaking: false });
    // Releases that were not looked up are never suggested.
    assert.equal(suggest(lookup.history, lookup.advisories, "1.0.0"), null);
  });

  it("says when only a new major version helps, and when nothing does", async () => {
    answer({ packages, affected: { "demo@1.0.0": ["X-1"], "demo@1.1.0": ["X-1"], "demo@1.2.0": ["X-1"] } });
    const lookup = await lookUp({ ecosystem: "npm", name: "demo", version: "1.0.0" });
    assert.ok(lookup.found);
    const advisories = await complete(lookup);
    assert.deepEqual(suggest(lookup.history, advisories, "1.0.0"), { version: "2.0.0", breaking: true });
    assert.equal(suggest(lookup.history, advisories.set("2.0.0", [{ id: "X-1" }]), "1.0.0"), null);
  });

  it("takes the latest release if no version is given", async () => {
    answer({ packages });
    const lookup = await lookUp({ ecosystem: "npm", name: "demo" });
    assert.ok(lookup.found && lookup.version === "2.0.0");
  });

  it("uses the spelling of the source", async () => {
    answer({ packages: { "pypi/demo": { "3.2": "2021-01-01" } } });
    const lookup = await lookUp({ ecosystem: "PyPI", name: "demo", version: "3.2.0" });
    assert.ok(lookup.found && lookup.version === "3.2");
  });

  it("still looks up a release that has been removed", async () => {
    answer({ packages, affected: { "demo@1.0.9": ["MAL-1"] }, records: { "MAL-1": record("MAL-1") } });
    const lookup = await lookUp({ ecosystem: "npm", name: "demo", version: "1.0.9" });
    assert.ok(lookup.found);
    const [entry] = await entriesOf(lookup, "1.0.9");
    assert.equal(entry?.malicious, true);
  });

  it("reports a deleted malicious package and offers other sources", async () => {
    answer({ packages: { "cargo/demo": { "1.0.0": "2021-01-01" } }, records: { "MAL-2": record("MAL-2") } });
    const lookup = await lookUp({ ecosystem: "npm", name: "demo" });
    assert.ok(!lookup.found);
    assert.deepEqual(lookup.elsewhere, ["crates.io"]);
    assert.equal(lookup.entries[0]?.malicious, true);
  });

  it("asks for Go modules in both spellings", async () => {
    answer({ packages: { "go/github.com/Demo/x": { "v1.0.0": "2021-01-01" } }, affected: { "github.com/demo/x@v1.0.0": ["GO-1"] } });
    const lookup = await lookUp({ ecosystem: "Go", name: "github.com/Demo/x" });
    assert.ok(lookup.found);
    assert.deepEqual(lookup.advisories.get("v1.0.0"), [{ id: "GO-1" }]);
  });

  it("never turns an outage into a clean result", async () => {
    answer({ packages, status: { "api.osv.dev": 503 } });
    await assert.rejects(lookUp({ ecosystem: "npm", name: "demo" }), /api\.osv\.dev: status 503/);
    mock.restoreAll();
    answer({ packages, status: { "api.deps.dev": 500 } });
    await assert.rejects(lookUp({ ecosystem: "npm", name: "demo" }), /api\.deps\.dev/);
  });

  it("keeps a finding whose details are missing", async () => {
    answer({ packages, affected: { "demo@1.0.0": ["GHSA-lost"] } });
    const lookup = await lookUp({ ecosystem: "npm", name: "demo", version: "1.0.0" });
    assert.ok(lookup.found);
    const [entry] = await entriesOf(lookup, "1.0.0");
    assert.equal(entry?.incomplete, true);
  });
});

describe("fixed version", () => {
  const affected = (ecosystem: Ecosystem, name: string, events: object[], type = "ECOSYSTEM"): OsvRecord =>
    record("X", { affected: [{ package: { ecosystem, name }, ranges: [{ type, events }] }] });

  it("belongs to the release line in use", () => {
    const twoLines = affected("Maven", "g:a", [{ introduced: "2.0" }, { fixed: "2.3.1" }, { introduced: "2.4" }, { fixed: "2.12.2" }]);
    assert.equal(findFix(twoLines, "Maven", "g:a", "2.3"), "2.3.1");
    assert.equal(findFix(twoLines, "Maven", "g:a", "2.11.0"), "2.12.2");
    assert.equal(findFix(twoLines, "Maven", "g:a", "2.12.2"), null);
  });

  it("ignores other packages, other sources and commits", () => {
    const events = [{ introduced: "0" }, { fixed: "9.0" }];
    assert.equal(findFix(affected("PyPI", "Flask_Cors", events), "PyPI", "flask-cors", "1.0"), "9.0");
    assert.equal(findFix(affected("PyPI", "other", events), "PyPI", "flask-cors", "1.0"), null);
    assert.equal(findFix(affected("npm", "flask-cors", events), "PyPI", "flask-cors", "1.0"), null);
    assert.equal(findFix(affected("PyPI", "flask-cors", events, "GIT"), "PyPI", "flask-cors", "1.0"), null);
  });
});

describe("the same problem in several databases", () => {
  const entry = (id: string, extra: Partial<OsvRecord>) => toEntry(record(id, extra), "PyPI", "demo", "1.0");

  it("appears once, with the most complete text and rating", () => {
    const merged = mergeAliases([
      entry("PYSEC-2024-1", { aliases: ["CVE-2024-1"] }),
      entry("GHSA-aaaa", { aliases: ["CVE-2024-1"], database_specific: { severity: "HIGH" } }),
      entry("GHSA-bbbb", { aliases: ["CVE-2024-2"], database_specific: { severity: "CRITICAL" } }),
    ]);
    assert.deepEqual(merged.map((item) => [item.id, item.severity]), [["GHSA-bbbb", "CRITICAL"], ["GHSA-aaaa", "HIGH"]]);
    assert.deepEqual(merged[1]!.aliases, ["CVE-2024-1", "PYSEC-2024-1"]);
  });

  it("stays marked as malware", () => {
    const [only] = mergeAliases([entry("MAL-1", { aliases: ["GHSA-cccc"] }), entry("GHSA-cccc", { database_specific: { severity: "LOW" } })]);
    assert.deepEqual([only?.id, only?.malicious, only?.severity], ["GHSA-cccc", true, "CRITICAL"]);
  });
});
