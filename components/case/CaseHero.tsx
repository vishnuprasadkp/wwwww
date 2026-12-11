import Img from "@/components/ui/Img";
import type { CaseMeta } from "@/lib/cases";

export default function CaseHero({ meta }: { meta: CaseMeta }) {
  const rows = [
    ["Client", meta.client],
    ["Domain", meta.domain],
    ["Timeline", meta.timeline],
    ["My role", meta.role],
  ];
  // the three-line summary: the problem, what I did, the result
  const brief = [
    ["Problem", meta.problem],
    ["What I did", meta.did],
    ["Result", meta.result],
  ].filter(([, v]) => v);

  return (
    <header>
      <div className="grid gap-4 border-b border-rule px-5 pb-[27px] pt-[74px] md:grid-cols-2 md:px-8">
        <div className="md:self-start">
          <p className="font-mono text-sm leading-[22px] text-pigment-soft md:max-w-[40rem]">{meta.tags.join(" / ")}</p>
          <h1 className="mt-2.5 font-serif text-[1.875rem] leading-[40px] md:max-w-[40rem] md:text-[2.25rem] md:leading-[46px]">{meta.title}</h1>
        </div>
        <p className="text-[15px] leading-[24px] md:self-end md:pb-[6px] md:pr-[clamp(0px,7vw,140px)]">{meta.summary}</p>
      </div>

      <figure className="mt-5 px-5 md:mt-8 md:px-8">
        <Img id={meta.hero} priority />
      </figure>

      <dl className="mt-4 grid px-5 md:-mb-[43px] md:pl-8 md:pr-0 grid-cols-1 gap-y-6 md:mt-8 md:grid-cols-4 md:gap-y-8">
        {[...rows, ...brief].map(([k, v]) => (
          <div key={k} className="pr-6 md:pr-12">
            <dt className="font-mono text-[15px] leading-[24px] text-pigment-soft">{k}</dt>
            <dd className="mt-1 whitespace-pre-line text-[15px] leading-[24px]">{v}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}
