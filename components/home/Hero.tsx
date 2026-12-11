import LogoMarquee from "./LogoMarquee";
import ViewWork from "./ViewWork";

/**
 * The first screen: the name at the top left, the line of what Vishnu does in the right half with a short intro and
 * "See selected work" at its foot, and the client logos at the very foot of the first view. (The beetle film is out of
 * the hero for now; it moves to the About page later.)
 */
export default function Hero() {
  return (
    <section className="flex flex-col overflow-x-clip" style={{ minHeight: "calc(100svh - 57px)" }}>
      <div className="grid flex-1 content-center gap-x-8 gap-y-6 px-5 pb-16 pt-10 md:content-start md:grid-cols-2 md:px-8 md:pb-[90px] md:pt-[34vh]">
        <h1 className="text-[17px] leading-[26px] md:-mb-2">I&apos;m Vishnu</h1>
        <p className="max-w-[560px] text-[1.75rem] leading-[38px] md:row-span-1 md:text-[2rem] md:leading-[44px]">
          I design experiences for the complex systems that run real work.
        </p>
        {/* the button sits level with the description */}
        <div className="order-last mt-8 md:order-none md:-mt-1.5">
          <ViewWork />
        </div>
        <div className="@container -mt-3 md:-mt-2">
          <p className="max-w-[680px] text-[15px] leading-[24px] text-pigment">
            For the last five years I&apos;ve designed products for banks, governments and media companies,<br className="hidden @[620px]:block" />{" "}
            taking them from the first brief to something people use every day.
          </p>
        </div>
      </div>
      <LogoMarquee />
    </section>
  );
}
