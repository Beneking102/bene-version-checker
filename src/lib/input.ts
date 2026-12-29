// Understands the usual ways to write a package, for example "lodash@4.17.20", "requests==2.31.0",
// "npm install next", "org.example:lib:1.0" or a package URL.

import { ECOSYSTEM_IDS, ECOSYSTEMS, type Ecosystem } from "./ecosystems.ts";

export interface Request {
  ecosystem: Ecosystem;
  name: string;
  /** Missing means the latest release. */
  version?: string;
}

interface Parsed {
  /** Set only if the notation leaves no doubt. */
  ecosystem?: Ecosystem;
  name: string;
  version?: string;
}

const COMMANDS: Array<[RegExp, Ecosystem]> = [
  [/^(?:npm (?:install|i|add)|yarn add|pnpm (?:add|install|i)|bun add|npx)\s+/, "npm"],
  [/^(?:python3? -m )?pip3? install\s+/, "PyPI"],
  [/^(?:uv|poetry) add\s+/, "PyPI"],
  [/^go (?:get|install)\s+/, "Go"],
  [/^cargo (?:add|install)\s+/, "crates.io"],
  [/^(?:gem install|bundle add)\s+/, "RubyGems"],
  [/^dotnet add package\s+/, "NuGet"],
  [/^composer require\s+/, "Packagist"],
];

const MAX_LENGTH = 300;
const VALID_VERSION = /^v?\d[\w.+!~-]{0,99}$/i;
const byPurl = new Map(ECOSYSTEM_IDS.map((id) => [ECOSYSTEMS[id].purl, id]));

function split(text: string): Parsed {
  const purl = /^pkg:([a-z]+)\/([^@?#]+)(?:@([^?#]+))?/i.exec(text.replace(/^(pkg:[a-z]+\/)(?:%40|@)/i, "$1%40"));
  if (purl) {
    const ecosystem = byPurl.get(purl[1]!.toLowerCase());
    const name = decodeURIComponent(purl[2]!);
    return { ecosystem, name: ecosystem === "Maven" ? name.replace("/", ":") : name, version: purl[3] && decodeURIComponent(purl[3]) };
  }

  if (text.startsWith("pkg:")) return { name: "" };

  const [, key, value] = /^"([^"]+)"\s*:\s*"([^"]*)"\s*,?$/.exec(text) ?? [];
  if (key) {
    // A line from package.json or composer.json
    return { ecosystem: key.includes("/") && !key.startsWith("@") ? "Packagist" : "npm", name: key, version: value };
  }
  text = text.replace(/["'`,;]/g, " ").replace(/\s=\s/, " ").trim();

  const [, python, pythonVersion] = /^([\w.-]+)(?:\[[^\]]*\])?\s*(?:===?|~=|>=)\s*(.+)$/.exec(text) ?? [];
  if (python) return { ecosystem: "PyPI", name: python, version: pythonVersion };

  const [first = "", second] = text.split(/\s+/);
  const parts = first.split(":");
  if (parts.length > 1 && !first.includes("/")) {
    // Maven allows a type before the version: group:artifact:jar:1.0
    return { ecosystem: "Maven", name: parts.slice(0, 2).join(":"), version: parts.length > 2 ? parts.at(-1) : second };
  }
  if (parts.length === 2) return { ecosystem: "Packagist", name: parts[0]!, version: parts[1] };

  const at = first.lastIndexOf("@");
  const name = at > 0 ? first.slice(0, at) : first;
  const version = at > 0 ? first.slice(at + 1) : second;
  if (name.startsWith("@")) return { ecosystem: "npm", name, version };
  if (/^[\w-]+(?:\.[\w-]+)+\//.test(name)) return { ecosystem: "Go", name, version };
  if (name.includes("/")) return { ecosystem: "Packagist", name, version };
  return { name, version };
}

export function parseInput(raw: string): Parsed {
  let text = raw.trim().slice(0, MAX_LENGTH);
  let ecosystem: Ecosystem | undefined;
  let version: string | undefined;

  const command = COMMANDS.find(([pattern]) => pattern.test(text));
  if (command) {
    ecosystem = command[1];
    text = text.replace(command[0], "").replace(/(?:^|\s)(?:-v|--version)[\s=]+(\S+)/, (_, found: string) => {
      version = found;
      return "";
    });
    text = text.split(/\s+/).filter((part) => part && !part.startsWith("-")).join(" ");
  }

  const parsed = split(text);
  // A range counts with its lower end, words such as "latest" mean no fixed version.
  version = /^[\s"'~^<>=!([]*(v?\d[^\s"',|)\]]*)/i.exec(version ?? parsed.version ?? "")?.[1];
  return { ecosystem: ecosystem ?? parsed.ecosystem, name: parsed.name, version };
}

/** Only checked values reach the databases. Returns a text for the visitor if something is wrong. */
export function toRequest(parsed: Parsed, fallback: Ecosystem): Request | string {
  const ecosystem = parsed.ecosystem ?? fallback;
  if (!parsed.name) return "Enter the name of a package.";
  if (!ECOSYSTEMS[ecosystem].validName.test(parsed.name)) {
    return `This is not a valid package name for ${ecosystem}. A valid example: ${ECOSYSTEMS[ecosystem].example}`;
  }
  if (parsed.version && !VALID_VERSION.test(parsed.version)) return "This version number cannot be read.";
  // Packagist and its advisories know only lower case, all other sources are asked as written.
  const name = ecosystem === "Packagist" ? parsed.name.toLowerCase() : parsed.name;
  return { ecosystem, name, version: parsed.version };
}

/** Package URL without the leading "pkg:", used in the address bar behind the #. It never reaches a server. */
export function toAddress({ ecosystem, name, version }: Request): string {
  const path = (ecosystem === "Maven" ? name.replace(":", "/") : name).split("/").map(encodeURIComponent).join("/");
  return `${ECOSYSTEMS[ecosystem].purl}/${path}${version ? `@${encodeURIComponent(version)}` : ""}`;
}

export function fromAddress(hash: string): Request | null {
  try {
    const parsed = parseInput(`pkg:${hash.replace(/^#/, "")}`);
    if (!parsed.ecosystem) return null;
    const request = toRequest(parsed, parsed.ecosystem);
    return typeof request === "string" ? null : request;
  } catch {
    return null; // broken percent encoding
  }
}
