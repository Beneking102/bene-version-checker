import { Checker } from "@/components/Checker";
import { External, SiteFrame } from "@/components/SiteFrame";

const ANSWERS = [
  {
    title: "Is this version affected?",
    text: "You see every known vulnerability with its rating, a description and the sources, even if several databases list the same one.",
  },
  {
    title: "Since when, and until when?",
    text: "The time line shows all releases of the package. Those with known vulnerabilities are red, so you can tell when a problem was fixed.",
  },
  {
    title: "Which version instead?",
    text: "The suggestion is the closest newer release without a known vulnerability, because small steps break less than a jump to the latest one.",
  },
];

export function Home() {
  return (
    <SiteFrame>
      <Checker
        intro={
          <div>
            <h1 className="text-[2.6rem] leading-[1.04] font-semibold tracking-tight sm:text-6xl lg:text-[3.9rem]">Which version should you use?</h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-soft">
              Look up a package and see which releases have known vulnerabilities and which do not. For JavaScript, Python, Java, Go, Rust, Ruby, .NET and PHP.
            </p>
          </div>
        }
      >
        <section id="what-you-get" className="pt-16 sm:pt-24">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Three questions, one lookup</h2>
          <div className="mt-10 grid gap-x-10 gap-y-9 md:grid-cols-3">
            {ANSWERS.map((answer) => (
              <div key={answer.title}>
                <h3 className="text-xl font-semibold">{answer.title}</h3>
                <p className="mt-2.5 leading-relaxed text-soft">{answer.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-x-14 gap-y-6 pt-20 sm:pt-28 lg:grid-cols-[1fr_1.6fr]">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Good to know</h2>
          <ul className="space-y-4 text-lg leading-relaxed text-soft">
            <li>Only published vulnerabilities and reported malware are known. A clean result is not a guarantee.</li>
            <li>The result covers the package itself, not the packages it depends on.</li>
            <li>
              Your browser asks <External href="https://osv.dev">OSV.dev</External>, <External href="https://deps.dev">deps.dev</External> and,
              for PHP, <External href="https://packagist.org">Packagist</External> directly. This site never learns what you look up.
            </li>
          </ul>
        </section>
      </Checker>
    </SiteFrame>
  );
}
