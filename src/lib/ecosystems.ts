// The eight package sources, with everything that differs between them.

export const ECOSYSTEM_IDS = ["npm", "PyPI", "Maven", "Go", "crates.io", "RubyGems", "NuGet", "Packagist"] as const;
/** Names as OSV.dev uses them. */
export type Ecosystem = (typeof ECOSYSTEM_IDS)[number];

interface EcosystemInfo {
  language: string;
  /** Name in package URLs, see https://github.com/package-url/purl-spec */
  purl: string;
  /** Name in the API of deps.dev. Packagist is missing there and is asked directly. */
  depsDev: string | null;
  example: string;
  validName: RegExp;
  install: (name: string, version: string) => string;
  page: (name: string, version: string) => string;
}

const enc = encodeURIComponent;
const WORD = /^[a-z0-9][\w.-]*$/i;

export const ECOSYSTEMS: Record<Ecosystem, EcosystemInfo> = {
  npm: {
    language: "JavaScript",
    purl: "npm",
    depsDev: "npm",
    example: "lodash@4.17.20",
    validName: /^(?:@[a-z0-9~-][\w.~-]*\/)?[a-z0-9~_-][\w.~-]*$/i,
    install: (name, version) => `npm install ${name}@${version}`,
    page: (name, version) => `https://www.npmjs.com/package/${name}/v/${enc(version)}`,
  },
  PyPI: {
    language: "Python",
    purl: "pypi",
    depsDev: "pypi",
    example: "requests==2.31.0",
    validName: WORD,
    install: (name, version) => `pip install ${name}==${version}`,
    page: (name, version) => `https://pypi.org/project/${enc(name)}/${enc(version)}/`,
  },
  Maven: {
    language: "Java",
    purl: "maven",
    depsDev: "maven",
    example: "org.apache.logging.log4j:log4j-core:2.14.1",
    validName: /^[\w.-]+:[\w.-]+$/,
    install: (name, version) => `implementation("${name}:${version}")`,
    page: (name, version) => `https://central.sonatype.com/artifact/${name.split(":").map(enc).join("/")}/${enc(version)}`,
  },
  Go: {
    language: "Go",
    purl: "golang",
    depsDev: "go",
    example: "github.com/gin-gonic/gin@v1.7.0",
    validName: /^[\w.~-]+(?:\/[\w.~-]+)*$/,
    install: (name, version) => `go get ${name}@${version}`,
    page: (name, version) => `https://pkg.go.dev/${name}@${enc(version)}`,
  },
  "crates.io": {
    language: "Rust",
    purl: "cargo",
    depsDev: "cargo",
    example: "time@0.1.42",
    validName: /^[a-z0-9][\w-]*$/i,
    install: (name, version) => `cargo add ${name}@${version}`,
    page: (name, version) => `https://crates.io/crates/${enc(name)}/${enc(version)}`,
  },
  RubyGems: {
    language: "Ruby",
    purl: "gem",
    depsDev: "rubygems",
    example: "nokogiri@1.13.0",
    validName: WORD,
    install: (name, version) => `gem install ${name} -v ${version}`,
    page: (name, version) => `https://rubygems.org/gems/${enc(name)}/versions/${enc(version)}`,
  },
  NuGet: {
    language: ".NET",
    purl: "nuget",
    depsDev: "nuget",
    example: "Newtonsoft.Json@12.0.3",
    validName: WORD,
    install: (name, version) => `dotnet add package ${name} --version ${version}`,
    page: (name, version) => `https://www.nuget.org/packages/${enc(name)}/${enc(version)}`,
  },
  Packagist: {
    language: "PHP",
    purl: "composer",
    depsDev: null,
    example: "laravel/framework:8.0.0",
    validName: /^[a-z0-9](?:[_.-]?[a-z0-9]+)*\/[a-z0-9](?:[_.-]?[a-z0-9]+)*$/i,
    install: (name, version) => `composer require ${name}:${version}`,
    page: (name, version) => `https://packagist.org/packages/${name}#${enc(version)}`,
  },
};
