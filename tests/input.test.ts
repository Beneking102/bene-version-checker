import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ECOSYSTEM_IDS, ECOSYSTEMS } from "../src/lib/ecosystems.ts";
import { fromAddress, parseInput, toAddress, toRequest, type Request } from "../src/lib/input.ts";

describe("notations", () => {
  const cases: Array<[string, string | undefined, string, string | undefined]> = [
    ["lodash", undefined, "lodash", undefined],
    ["lodash@4.17.20", undefined, "lodash", "4.17.20"],
    ["lodash 4.17.20", undefined, "lodash", "4.17.20"],
    ["lodash@^4.17.20", undefined, "lodash", "4.17.20"],
    ["lodash@latest", undefined, "lodash", undefined],
    ["  \"lodash\": \"~4.17.20\", ", "npm", "lodash", "4.17.20"],
    ["\"laravel/framework\": \"^8.0\"", "Packagist", "laravel/framework", "8.0"],
    ["serde = \"1.0.100\"", undefined, "serde", "1.0.100"],
    ["@babel/core@7.24.0", "npm", "@babel/core", "7.24.0"],
    ["@babel/core", "npm", "@babel/core", undefined],
    ["npm install --save-dev next@14.2.5", "npm", "next", "14.2.5"],
    ["npm i @types/node", "npm", "@types/node", undefined],
    ["requests==2.31.0", "PyPI", "requests", "2.31.0"],
    ["requests[socks] >= 2.31.0, <3", "PyPI", "requests", "2.31.0"],
    ["pip install django", "PyPI", "django", undefined],
    ["pip install 'django==4.2'", "PyPI", "django", "4.2"],
    ["org.springframework:spring-core:5.3.0", "Maven", "org.springframework:spring-core", "5.3.0"],
    ["org.springframework:spring-core:jar:5.3.0", "Maven", "org.springframework:spring-core", "5.3.0"],
    ["com.google.guava:guava 31.0-jre", "Maven", "com.google.guava:guava", "31.0-jre"],
    ["github.com/gin-gonic/gin@v1.7.0", "Go", "github.com/gin-gonic/gin", "v1.7.0"],
    ["go get golang.org/x/net@v0.17.0", "Go", "golang.org/x/net", "v0.17.0"],
    ["cargo add serde@1.0.100", "crates.io", "serde", "1.0.100"],
    ["gem install rails -v 7.0.1", "RubyGems", "rails", "7.0.1"],
    ["bundle add rails --version 7.0.1", "RubyGems", "rails", "7.0.1"],
    ["dotnet add package Newtonsoft.Json --version 12.0.3", "NuGet", "Newtonsoft.Json", "12.0.3"],
    ["laravel/framework", "Packagist", "laravel/framework", undefined],
    ["composer require laravel/framework:^8.0", "Packagist", "laravel/framework", "8.0"],
    ["laravel/framework:8.0.0", "Packagist", "laravel/framework", "8.0.0"],
    ["pkg:npm/%40babel/core@7.24.0", "npm", "@babel/core", "7.24.0"],
    ["pkg:npm/@babel/core@7.24.0", "npm", "@babel/core", "7.24.0"],
    ["pkg:maven/org.springframework/spring-core@5.3.0?type=jar", "Maven", "org.springframework:spring-core", "5.3.0"],
    ["pkg:golang/github.com/gin-gonic/gin@v1.7.0", "Go", "github.com/gin-gonic/gin", "v1.7.0"],
  ];
  for (const [text, ecosystem, name, version] of cases) {
    it(text, () => assert.deepEqual(parseInput(text), { ecosystem, name, version }));
  }
});

describe("checks before anything is sent", () => {
  it("accepts the example of every source", () => {
    for (const id of ECOSYSTEM_IDS) {
      const request = toRequest(parseInput(ECOSYSTEMS[id].example), id);
      assert.ok(typeof request === "object" && request.ecosystem === id && request.version, `${id}: ${JSON.stringify(request)}`);
    }
  });

  it("rejects what cannot be a package", () => {
    for (const text of ["", "   ", "../../etc/passwd", "a?b=1", "<script>", "name%2f..", "https://example.com/x?y"]) {
      assert.equal(typeof toRequest(parseInput(text), "npm"), "string", text);
    }
  });

  it("writes Packagist names in lower case, because the advisories only know those", () => {
    assert.deepEqual(toRequest(parseInput("Laravel/Framework@v8.0.0"), "npm"), { ecosystem: "Packagist", name: "laravel/framework", version: "v8.0.0" });
  });
});

describe("address bar", () => {
  const requests: Request[] = [
    { ecosystem: "npm", name: "@babel/core", version: "7.24.0" },
    { ecosystem: "npm", name: "lodash", version: undefined },
    { ecosystem: "Maven", name: "com.google.guava:guava", version: "31.0-jre" },
    { ecosystem: "Go", name: "github.com/docker/docker", version: "v20.10.0+incompatible" },
    { ecosystem: "crates.io", name: "time", version: "0.1.42" },
    { ecosystem: "Packagist", name: "laravel/framework", version: "v8.0.0" },
  ];
  for (const request of requests) {
    it(`keeps ${request.name}`, () => assert.deepEqual(fromAddress(`#${toAddress(request)}`), request));
  }
  it("ignores everything else", () => {
    for (const hash of ["", "#", "#what-you-get", "#npm/", "#unknown/x@1", "#npm/%E0%A4%A", "#npm/<img>@1"]) assert.equal(fromAddress(hash), null, hash);
  });
});
