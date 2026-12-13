import { Footer, Hero, TopBar } from "../ui/Frame";
import { delay } from "../ui/motion";
import { HowItWorks } from "./HowItWorks";
import { Recon } from "./Recon";

export const SOURCE = "https://github.com/Tasti-io/demo-delivery-recon";

export function App() {
  return (
    <>
      <a
        href="#tool"
        className="sr-only z-50 rounded-lg bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to the reconciliation
      </a>
      <TopBar name="Delivery money" source={SOURCE} />
      <main id="top">
        <Hero
          kicker="Delivery money · a working demo"
          title={
            <>
              Where the delivery money <span className="text-accent-text">went</span>.
            </>
          }
          lead="DoorDash, Uber Eats and SkipTheDishes each send a payout statement. The till knows what was ordered, the bank knows what arrived, and nobody puts the three side by side. This does, order by order, for four weeks of a fictional two-site group, and shows every row behind every dollar."
        />
        <section
          id="tool"
          aria-label="The reconciliation"
          className="relative z-[1] mx-auto max-w-[1180px] scroll-mt-20 px-3 sm:px-5"
        >
          <div className="card-float fade-up p-4 sm:p-7" style={delay(180)}>
            <Recon />
          </div>
        </section>
        <HowItWorks />
      </main>
      <Footer
        source={SOURCE}
        note="Every figure here is a sum of rows from seeded sample data, and the same day always gives the same page."
      />
    </>
  );
}
