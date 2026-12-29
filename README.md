# bene-version-checker

Shows which releases of a package have known vulnerabilities and which one to use instead. Works for npm, PyPI, Maven, Go, crates.io, RubyGems, NuGet and Packagist.

**Use it: [version-checker.benedikt-pkr.info](https://version-checker.benedikt-pkr.info)**

![CI](https://github.com/Beneking102/bene-version-checker/actions/workflows/ci.yml/badge.svg)
![License: BUSL-1.1](https://img.shields.io/badge/license-BUSL--1.1-blue)

## What it does

- Looks up every release of a package and draws them on a time line, affected ones in red
- Shows rating, CVSS score, advisory text, fixed version and sources for the version you use
- Merges entries that several databases list for the same problem
- Suggests the closest newer release without a known vulnerability and says if it leaves your release line
- Recognises malicious versions and packages, even if they have already been deleted from the package source
- Shows deprecation notices of the maintainers

## Input

The package source is recognised from the notation, otherwise you choose it.

| Notation | Example |
|---|---|
| Name and version | `lodash@4.17.20`, `lodash 4.17.20` |
| Python | `requests==2.31.0` |
| Maven | `org.apache.logging.log4j:log4j-core:2.14.1` |
| Go | `github.com/gin-gonic/gin@v1.7.0` |
| PHP | `laravel/framework:8.0.0` |
| Install command | `npm install next@14.2.5`, `gem install rails -v 7.0.1` |
| Line from `package.json` or `composer.json` | `"lodash": "~4.17.20"` |
| Package URL | `pkg:npm/%40babel/core@7.24.0` |

Without a version you get the latest release. A result can be shared as a link, for example `/#npm/lodash@4.17.20`.

## What it cannot tell you

- Only published vulnerabilities and reported malware are known. A clean result is not a guarantee.
- It covers the package itself, not the packages it depends on. For a whole npm project, use [bene-npm-scanner](https://github.com/Beneking102/bene-npm-scanner).
- Names are case-sensitive in most package sources.

## Privacy

The checker is a static website without a server of its own. Your browser asks [OSV.dev](https://osv.dev), [deps.dev](https://deps.dev) and, for PHP, [Packagist](https://packagist.org) directly. What you look up stands behind the `#` in the address, a part that browsers never send to the website. There are no cookies, no analytics and no other external requests.

## Security

| Topic | Implementation |
|---|---|
| Content Security Policy | `default-src 'none'`, scripts, styles and fonts only from this website, connections only to the three databases |
| Attack surface | Finished files only, no server code, no database, no accounts |
| Input | Names and versions are checked per package source before anything is sent, also for links |
| Output | Advisory text is shown as text and never as HTML, links have to start with `https:` |
| Errors | If a database does not answer, the check fails visibly and never reports a clean result |
| Dependencies | React, React DOM and three fonts. `npm audit` runs with every change and every Monday |

Please report security problems to contact@benedikt-pkr.info.

## Run it yourself

Requires Node.js 22.18 or newer.

```bash
git clone https://github.com/Beneking102/bene-version-checker.git
cd bene-version-checker
npm install
npm run dev
```

| Command | Purpose |
|---|---|
| `npm run build` | Writes the finished website to `dist` |
| `npm test` | Unit tests |
| `npm run lint`, `npm run type-check` | Code checks |

The folder `dist` runs on any static host. `public/_headers` sets the security headers on Cloudflare Pages and Netlify, other hosts need the same values in their own configuration.

## Project structure

| Path | Content |
|---|---|
| `src/lib/input.ts` | Reads the notations and checks them |
| `src/lib/ecosystems.ts` | Everything that differs between the package sources |
| `src/lib/versions.ts` | Compares version numbers |
| `src/lib/registry.ts`, `osv.ts` | Clients for the databases |
| `src/lib/check.ts` | The check itself and the suggested version |
| `src/pages/`, `src/components/` | Website |

## Data and license

Release dates come from deps.dev and Packagist, advisories from OSV.dev and the [databases it collects](https://osv.dev/#sources), such as the [GitHub Advisory Database](https://github.com/github/advisory-database) (CC BY 4.0). This project is not affiliated with any of them.

The source code is available under the [Business Source License 1.1](LICENSE) and changes to the MIT License on 1 January 2028. © Benedikt Pankratz
