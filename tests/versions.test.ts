import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Ecosystem } from "../src/lib/ecosystems.ts";
import { compareVersions, isPrerelease, releaseLine, variant } from "../src/lib/versions.ts";

describe("order", () => {
  // Every list is in the order that the documentation of the source defines.
  const lists: Array<[Ecosystem, string[]]> = [
    ["npm", ["0.9.10", "1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0", "1.0.1", "1.10.0", "2.0.0"]],
    ["PyPI", ["1.0.dev456", "1.0a1", "1.0a2", "1.0b1", "1.0rc1", "1.0", "1.0.post456", "1.0.15", "1.1.dev1", "1.1"]],
    ["Maven", ["1.0-alpha-1", "1.0-beta-1", "1.0-milestone-1", "1.0-rc1", "1.0-SNAPSHOT", "1.0", "1.0-sp1", "1.0.1", "1.1"]],
    ["RubyGems", ["1.0.0.alpha", "1.0.0.beta1", "1.0.0.rc1", "1.0.0", "1.0.0.1", "1.0.1"]],
    ["Go", ["v0.9.0", "v1.0.0-rc.1", "v1.0.0", "v1.2.0", "v1.10.0"]],
    ["NuGet", ["3.5.8", "4.0.1", "10.0.1-beta1", "10.0.1", "10.0.1.5"]],
    ["Packagist", ["v8.0.0-beta1", "v8.0.0-RC1", "v8.0.0", "8.0.0-p1", "v8.0.1"]],
  ];
  for (const [ecosystem, sorted] of lists) {
    it(ecosystem, () => {
      const mixed = [...sorted].sort(); // alphabetical
      assert.deepEqual(mixed.sort((a, b) => compareVersions(a, b, ecosystem)), sorted);
    });
  }

  it("treats different spellings as equal", () => {
    const same: Array<[Ecosystem, string, string]> = [
      ["PyPI", "3.2", "3.2.0"],
      ["Go", "1.9.0", "v1.9.0"],
      ["Go", "v20.10.0", "v20.10.0+incompatible"],
      ["Maven", "5.3.0", "5.3.0.RELEASE"],
      ["Maven", "4.1.0.Final", "4.1"],
      ["Packagist", "8.0.0", "v8.0.0"],
    ];
    for (const [ecosystem, a, b] of same) assert.equal(compareVersions(a, b, ecosystem), 0, `${a} and ${b}`);
  });
});

it("recognises pre-releases", () => {
  const pre: Array<[Ecosystem, string]> = [["npm", "15.0.0-canary.1"], ["PyPI", "6.0.3rc0"], ["PyPI", "1.0.post1.dev2"], ["Maven", "3.0.0-beta3"], ["RubyGems", "1.9.0.rc1"], ["Packagist", "v8.0.0-beta1"]];
  const finished: Array<[Ecosystem, string]> = [["npm", "15.0.0"], ["PyPI", "1.0.post1"], ["Maven", "33.8.0-jre"], ["Maven", "5.3.0.RELEASE"], ["Go", "v2.0.0+incompatible"], ["RubyGems", "8.1.4.1"]];
  for (const [ecosystem, version] of pre) assert.equal(isPrerelease(version, ecosystem), true, version);
  for (const [ecosystem, version] of finished) assert.equal(isPrerelease(version, ecosystem), false, version);
});

it("keeps variants and release lines apart", () => {
  assert.equal(variant("31.0-jre", "Maven"), "jre");
  assert.equal(variant("31.0-android", "Maven"), "android");
  assert.equal(variant("5.3.0.RELEASE", "Maven"), "");
  assert.equal(releaseLine("v1.9.0"), "1");
  assert.equal(releaseLine("0.13.2"), "0.13");
});
