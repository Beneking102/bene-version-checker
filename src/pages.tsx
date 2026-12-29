// Every page as finished HTML. Only the start page needs JavaScript in the browser.

import { StrictMode, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";
import { Privacy } from "./pages/Privacy";

export interface Page {
  file: string;
  /** Public address, missing for pages that should not be found by search engines. */
  path?: string;
  title: string;
  description: string;
  html: string;
  interactive: boolean;
}

const html = (page: ReactNode) => renderToString(<StrictMode>{page}</StrictMode>);

export const pages: Page[] = [
  {
    file: "index.html",
    path: "/",
    title: "bene-version-checker: find the package version without known vulnerabilities",
    description:
      "Look up a package from npm, PyPI, Maven, Go, crates.io, RubyGems, NuGet or Packagist and see which releases have known vulnerabilities.",
    html: html(<Home />),
    interactive: true,
  },
  {
    file: "privacy.html",
    path: "/privacy",
    title: "Privacy | bene-version-checker",
    description: "Which data bene-version-checker processes, in English and German.",
    html: html(<Privacy />),
    interactive: false,
  },
  {
    file: "404.html",
    title: "Page not found | bene-version-checker",
    description: "This page does not exist.",
    html: html(<NotFound />),
    interactive: false,
  },
];
