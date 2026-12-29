import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { lookUp, type Lookup } from "@/lib/check";
import { ECOSYSTEM_IDS, ECOSYSTEMS, type Ecosystem } from "@/lib/ecosystems";
import { fromAddress, parseInput, toAddress, toRequest, type Request } from "@/lib/input";
import { Missing } from "./Missing";
import { ReleaseField } from "./ReleaseField";
import { Result } from "./Result";

type View = { name: "start" } | { name: "loading"; request: Request } | { name: "result"; lookup: Lookup; version?: string; number: number };

const EXAMPLES: Array<{ label: string; request: Request }> = [
  { label: "Log4j 2.14.1", request: { ecosystem: "Maven", name: "org.apache.logging.log4j:log4j-core", version: "2.14.1" } },
  { label: "lodash 4.17.20", request: { ecosystem: "npm", name: "lodash", version: "4.17.20" } },
  { label: "Django 4.2", request: { ecosystem: "PyPI", name: "Django", version: "4.2" } },
];

const write = ({ ecosystem, name, version }: Request) =>
  version ? `${name}${ecosystem === "PyPI" ? "==" : ecosystem === "Maven" || ecosystem === "Packagist" ? ":" : "@"}${version}` : name;

export function Checker({ intro, children }: { intro: ReactNode; children: ReactNode }) {
  const [view, setView] = useState<View>({ name: "start" });
  const [chosen, setChosen] = useState<Ecosystem>("npm");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const running = useRef<AbortController>(null);
  const lookups = useRef(0);
  // The notation decides if it is clear, otherwise the choice of the visitor counts.
  const ecosystem = parseInput(text).ecosystem ?? chosen;

  async function run(request: Request, address: "push" | "keep" = "push") {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setError(null);
    setChosen(request.ecosystem);
    setText(write(request));
    setView({ name: "loading", request });
    if (address === "push") window.history.pushState(null, "", `#${toAddress(request)}`);
    try {
      const lookup = await lookUp(request, controller.signal);
      setView({ name: "result", lookup, version: lookup.found ? lookup.version : undefined, number: ++lookups.current });
      window.scrollTo({ top: 0 });
    } catch {
      if (controller.signal.aborted) return;
      setError("The databases could not be reached, so nothing was checked. Please check your connection and try again.");
      setView({ name: "start" });
    }
  }

  // Links to a result and the back button. Everything behind the # stays in the browser.
  useEffect(() => {
    const open = () => {
      const request = fromAddress(window.location.hash);
      if (request) void run(request, "keep");
      else {
        running.current?.abort();
        setView({ name: "start" });
        const target = document.getElementById(window.location.hash.slice(1));
        if (!target && window.location.hash) requestAnimationFrame(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView());
      }
    };
    open();
    window.addEventListener("popstate", open);
    return () => window.removeEventListener("popstate", open);
  }, []);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const request = toRequest(parseInput(text), chosen);
    if (typeof request === "string") setError(request);
    else void run(request);
  }

  function select(version: string) {
    if (view.name !== "result" || !view.lookup.found) return;
    const { ecosystem, name } = view.lookup.history;
    const request = { ecosystem, name, version };
    setView({ ...view, version });
    setText(write(request));
    window.history.replaceState(null, "", `#${toAddress(request)}`);
  }

  const form = (
    <form onSubmit={submit} className={`panel min-w-0 rounded-3xl p-4 ${view.name === "start" ? "sm:p-5" : ""}`}>
      <fieldset>
        <legend className="sr-only">Package source</legend>
        <div className="flex flex-wrap gap-1">
          {ECOSYSTEM_IDS.map((id) => (
            <label key={id} className="choice">
              <input
                type="radio"
                name="ecosystem"
                value={id}
                checked={ecosystem === id}
                onChange={() => {
                  setChosen(id);
                  setError(null);
                  // The text belongs to another source, so it cannot stay.
                  if (parseInput(text).ecosystem) setText("");
                }}
                className="sr-only"
              />
              {id}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <label htmlFor="package" className="sr-only">Package and version</label>
          <input
            id="package"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
            placeholder={ECOSYSTEMS[ecosystem].example}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            aria-invalid={error !== null}
            aria-describedby={error ? "problem" : "hint"}
            className="field w-full font-mono text-[0.9375rem]"
          />
        </div>
        <button type="submit" disabled={view.name === "loading"} className="action action-main min-h-13 disabled:opacity-60">Check</button>
      </div>
      {error ? (
        <p id="problem" role="alert" className="mt-3 px-1 leading-relaxed text-high">{error}</p>
      ) : (
        view.name === "start" && <p id="hint" className="mt-3 px-1 text-sm leading-relaxed text-soft">Without a version, you get the latest release. Install commands work as well.</p>
      )}
    </form>
  );

  if (view.name === "start") {
    return (
      <>
        <div className="relative isolate grid items-center gap-x-14 gap-y-10 pt-8 pb-10 sm:pt-16 lg:min-h-[34rem] lg:grid-cols-[1fr_1.12fr] lg:pt-6">
          <ReleaseField className="release-field" />
          {intro}
          <div className="min-w-0">
            {form}
            <div className="mt-4 flex flex-wrap items-center gap-2 px-1">
              <span className="mr-1 text-sm text-soft">Examples</span>
              {EXAMPLES.map(({ label, request }) => (
                <button key={label} type="button" onClick={() => void run(request)} className="action action-quiet text-sm">{label}</button>
              ))}
            </div>
          </div>
        </div>
        {children}
      </>
    );
  }

  return (
    <div className="pt-2">
      <h1 className="sr-only">Package check</h1>
      {form}
      {view.name === "loading" && (
        <section aria-live="polite" className="min-h-dvh pt-10">
          <h2 className="text-4xl font-semibold tracking-tight break-words sm:text-5xl">{view.request.name}</h2>
          <p className="waiting mt-4 text-xl text-soft">Looking it up</p>
        </section>
      )}
      {view.name === "result" &&
        (view.lookup.found ? (
          <Result key={view.number} lookup={view.lookup} version={view.version!} onSelect={select} />
        ) : (
          <Missing
            lookup={view.lookup}
            onEcosystem={(id) => {
              const { name, version } = (view.lookup as Extract<Lookup, { found: false }>).request;
              void run({ ecosystem: id, name, version });
            }}
          />
        ))}
    </div>
  );
}
