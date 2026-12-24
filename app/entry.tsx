"use client";
import { useEffect, useState, type CSSProperties } from "react";
import {
  Download,
  ArrowRight,
  ArrowUpRight,
  Code2,
  MessagesSquare,
  GitFork,
  ArrowLeft,
} from "lucide-react";
import { Status, Banner } from "./signals";
import Assistant from "./assistant";
import type { Brand } from "./shared";
const repo = "https://github.com/lowtidecoder/Veyra-AI";
export default function Entry({
  initialBrand,
  hosted = false,
}: {
  initialBrand: Brand;
  hosted?: boolean;
}) {
  const [brand, setBrand] = useState(initialBrand);
  const [phase, setPhase] = useState<
    "checking" | "landing" | "opening" | "chat" | "error"
  >("checking");
  const [signedIn, setSignedIn] = useState(false);
  const [registration, setRegistration] = useState(false);
  const [page, setPage] = useState("");
  useEffect(() => {
    let active = true;
    const query = new URLSearchParams(location.search);
    const section = query.get("page") || "";
    setPage(section);
    fetch("/api/config", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = (await r.json()) as { scope: string; brand: Brand; registration?: boolean };
        if (!active) return;
        setBrand(data.brand);
        setRegistration(data.registration === true);
        setSignedIn(Boolean(data.scope && data.scope !== "guest"));
        setPhase(
          data.scope && data.scope !== "guest" && !section
            ? "opening"
            : "landing",
        );
      })
      .catch(() => {
        if (active) setPhase("error");
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (phase !== "opening") return;
    const timer = setTimeout(
      () => setPhase("chat"),
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1100,
    );
    return () => clearTimeout(timer);
  }, [phase]);
  const name = /\bai$/i.test(brand.name) ? brand.name : brand.name + " AI";
  const logo = brand.logo || "/veyra-ai.png";
  const signin =
    (hosted ? "/signin-with-chatgpt?return_to=" : "/login?return_to=") +
    encodeURIComponent("/");
  if (page === "status") return <Status />;
  if (phase === "opening" || phase === "checking")
    return (
      <div className="ignition" role="status">
        <div className="coreHalo">
          <i />
          <i />
          <i />
          <img alt="" src={logo} />
        </div>
        <h1>{name}</h1>
        <small>
          {phase === "checking"
            ? "Checking workspace"
            : "Opening your workspace"}
        </small>
        <div className="ray" />
      </div>
    );
  if (phase === "chat")
    return (
      <div className="revealChat">
        <Assistant initialBrand={brand} />
      </div>
    );
  const legal = page === "terms" || page === "privacy";
  const discord =
    /^https:\/\/(discord\.gg\/|discord\.com\/invite\/)[a-zA-Z0-9_-]+$/.test(
      brand.discord || "",
    )
      ? brand.discord
      : "";
  return (
    <div
      className={"gateway " + phase}
      style={{ "--accent": brand.color } as CSSProperties}
    >
      <div className="skyline" />
      <div className="starfield" />
      <div>
        {!page || page === "home" ? <Banner /> : null}
        <div className="mast">
          <a className="homeMark" href="/?page=home">
            <img src={brand.logo || "/veyra-ai.png"} alt="" />
            {name}
          </a>
          <div className="community">
            <a href="/?page=status">Status</a>
            <a
              href={discord || "/?page=discord"}
              target={discord ? "_blank" : undefined}
              rel="noreferrer"
            >
              <MessagesSquare size={17} />
              Discord
            </a>
            <a href={repo} target="_blank" rel="noreferrer">
              <GitFork size={17} />
              GitHub
              <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      </div>
      {page === "download" ? (
        <section className="localPage">
          <div className="localIntro">
            <div className="orbit">
              <i />
              <i />
              <span className="orbFace" aria-hidden="true" />
            </div>
            <h1>
              Veyra <em>Local</em>
            </h1>
            <p>
              Chat, write and code on your computer.
              <br />
              No Veyra login, API key or subscription required.
            </p>
            <a
              className="enterBtn"
              href="https://veyra-ai-studio.viridmap32.chatgpt.site/Veyra-Local.zip"
              download="Veyra-Local.zip"
            >
              <Download size={19} />
              Download ZIP
            </a>
            <small>
              <a
                href="https://www.virustotal.com/gui/file/c4056704a2e9ca1d77da72bc13634dd97c7d76943d1cb5a458b7c80b61174e1f?nocache=1"
                target="_blank"
                rel="noreferrer"
              >
                View VirusTotal report ↗
              </a>
            </small>
            <small>
              Windows · macOS · Linux &nbsp; / &nbsp; Requires Node.js 24
            </small>
          </div>
          <div className="localSteps">
            <h2>Get started</h2>
            <ol>
              <li>
                <strong>
                  Install{" "}
                  <a
                    href="https://nodejs.org/en/download"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Node.js 24 ↗
                  </a>
                </strong>
                <p>Already installed? Skip this step.</p>
              </li>
              <li>
                <strong>Extract the ZIP</strong>
                <p>Keep the files together in the Veyra-Local folder.</p>
              </li>
              <li>
                <strong>Start Veyra</strong>
                <p>
                  On Windows, double-click Start Veyra.cmd. On macOS or Linux,
                  open the folder in Terminal and run{" "}
                  <code>node start.mjs</code>.
                </p>
              </li>
            </ol>
            <p>
              The app opens in your browser. Allow about 550 MB for the initial
              model download. Internet is needed for setup and if the model
              cache is cleared.
            </p>
            <p>
              Local chat history stays in this browser. Cloud replies, paid
              features and account sync are available separately on the web.
            </p>
            <a className="webLink" href="/">
              Use Veyra on the web <ArrowRight size={16} />
            </a>
          </div>
          <aside className="echoCloud">
            <img src="/veyra-echo.png" width="80" height="80" alt="" />
            <div>
              <h2>
                <a href="/echo.html">Veyra Echo for Discord ↗</a>
              </h2>
              <p>
                Host your own AI bot on Render. Ask questions or debug code with{" "}
                <code>/echo</code>.
              </p>
              <small>
                Requires Discord and Groq credentials. Prompts go to Groq.
                Hosting and API fees may apply.
              </small>
              <p>
                <a href="/echo-terms.html">Echo terms</a> ·{" "}
                <a href="/echo-privacy.html">Echo privacy</a>
              </p>
            </div>
            <div>
              <a
                className="enterBtn"
                href="https://render.com/deploy?repo=https://github.com/lowtidecoder/Veyra-Echo"
              >
                Deploy to Render <ArrowUpRight size={16} />
              </a>
              <a
                className="webLink"
                href="https://github.com/lowtidecoder/Veyra-Echo"
              >
                Bot setup guide <ArrowRight size={16} />
              </a>
            </div>
          </aside>
        </section>
      ) : legal ? (
        <article className="policy">
          <a href="/?page=home">
            <ArrowLeft size={16} /> Home
          </a>
          <h1>{page === "terms" ? "Terms of Service" : "Privacy Policy"}</h1>
          <small>{name} · Effective December 18, 2026</small>
          {page === "terms" ? (
            <>
              <h2>Using the service</h2>
              <p>
                By signing in, you agree to these terms. Only use an account
                you’re authorized to access. Keep your login private. You must
                be able to enter this agreement and follow the rules of your
                sign-in provider.
              </p>
              <h2>Your work and AI replies</h2>
              <p>
                You keep your rights in what you submit. Give us permission to
                process it to provide the features you choose. Only share
                content you have permission to use. AI can make mistakes or
                generate similar answers for different people. Review replies
                before using them, especially for important decisions.
              </p>
              <h2>Acceptable use</h2>
              <p>
                Don’t use the service to break the law, impersonate others,
                infringe rights, distribute malware, harass people or disrupt
                access. We may restrict accounts for abuse or security risks.
              </p>
              <h2>Existing subscriptions</h2>
              <p>
                Where available, Standard and Plus renew monthly in USD at the price
                shown at checkout until canceled. Stripe processes payments. Use
                Settings → Account → Manage billing to view invoices or cancel before
                renewal. Cancellation takes effect at the end of the paid
                period. Plan switches may result in immediate prorated charges.
                Contact the operator with billing or refund questions.
                Applicable consumer rights remain in effect.
              </p>
              <p>
                <a href="/billing.html">
                  Veyra cancellation and refund instructions
                </a>
              </p>
              <h2>Availability and open source</h2>
              <p>
                Features and model availability depend on your browser and
                deployment. Keep backups of important chats. The{" "}
                <a href={repo + "/blob/main/LICENSE"}>MIT license</a> covers the
                published app code. Model weights, third-party components and
                hosted services have separate terms. These terms apply to this
                installation. We’ll post changes here with an updated date.
              </p>
            </>
          ) : (
            <>
              <h2>Sign-in and accounts</h2>
              <p>
                {hosted
                  ? "ChatGPT handles sign-in. The site receives an account identifier, email and, when available, a display name. It uses your identifier to associate settings, saved tools and plan access with you."
                  : "This self-hosted installation uses an operator-issued username and password. The server verifies credentials and uses the username for settings, saved tools and plan access."}{" "}
                The hosting provider may process IP addresses and request logs
                to operate the site.
              </p>
              <h2>Chats on your device</h2>
              <p>
                Regular chats, attached text, bookmarks and preferences stay in
                browser storage until removed or cleared. Temporary chats stay
                in memory while open. Other people with access to your browser
                profile may see saved data. Use Settings → Clear history or
                clear site data on your device.
              </p>
              <h2>Where AI runs</h2>
              <p>
                On-device mode runs in your browser. Downloading model files can
                connect your device to Hugging Face. When cloud replies are
                enabled and selected, including through Auto, recent messages
                and attached text go through the server to OpenAI with response
                storage disabled. Providers may retain operational or safety
                logs. Temporary mode does not change this processing. Dictation
                may use your browser vendor’s speech service. Avoid submitting
                secrets or sensitive information.
              </p>
              <h2>Saved tools and billing</h2>
              <p>
                Personal prompts and assistant profiles sync to the server until
                deleted. We store account identifiers, usage counters,
                subscription status, Stripe references and webhook event
                identifiers for access, abuse prevention and billing
                reconciliation. Stripe handles payment details. Billing records
                may be retained for accounting, disputes or legal obligations.
                Canceling a plan does not erase account records.
              </p>
              <h2>Storage and Discord</h2>
              <p>
                Browser storage supports settings and chat history. Login and
                payment providers may use cookies for authentication and fraud
                prevention. Clearing site data may sign you out and remove local
                chats. See the separate{" "}
                <a href="/echo-privacy.html">Echo privacy policy</a> for Discord
                commands.
              </p>
              <h2>Your choices</h2>
              <p>
                You can remove saved tools in My tools. Contact the operator for
                account access, corrections or deletion. GitHub and Discord are
                external services with their own privacy policies. Publishing
                the app’s source code does not publish your chats or account
                data. We’ll update this page when practices change.
              </p>
            </>
          )}
          <h2>Contact</h2>
          {hosted && <p>Veyra · New York, USA</p>}
          {brand.support ? (
            <a href={"mailto:" + brand.support}>{brand.support}</a>
          ) : (
            <p>
              For this installation, contact the site operator. For a private
              contact channel, ask the{" "}
              <a href={repo + "/issues"}>project maintainers</a> how to reach
              them. Issues are public. Never post personal or billing details
              there.
            </p>
          )}
        </article>
      ) : page === "discord" ? (
        <article className="policy">
          <h1>Discord community</h1>
          <p>
            The server invite hasn’t been added yet. Follow development on{" "}
            <a href={repo}>GitHub</a>.
          </p>
          <a href="/?page=home">Back to home</a>
        </article>
      ) : (
        <div className="introCore firstLight">
          <div className="constellation">
            <svg viewBox="0 0 440 440" fill="none" aria-hidden="true">
              {Array.from({ length: 32 }, (_, i) => (
                <ellipse
                  key={i}
                  cx="220"
                  cy="220"
                  rx={210 - i * 1.6}
                  ry={60 + i * 3}
                  transform={"rotate(" + (i * 4 - 70) + " 220 220)"}
                  stroke={i < 15 ? "#a7a1ff" : "#79f8e6"}
                  strokeOpacity={0.13 + i * 0.006}
                  strokeWidth=".8"
                />
              ))}
            </svg>
            <div className="orbit">
              <i />
              <i />
              {brand.logo ? (
                <img src={logo} alt="" className="custom" />
              ) : (
                <span className="orbFace" aria-hidden="true" />
              )}
            </div>
          </div>
          <div className="story">
            <div className="edition">VEYRA / 1.3 · OPEN SOURCE</div>
            <h1>
              One workspace.
              <br />
              <em>Your choice of AI.</em>
            </h1>
            <p>
              Draft a story, review code or explore market data. Run a model on
              your device or connect your favorite provider.
            </p>
            {phase === "error" ? (
              <button className="enterBtn" onClick={() => location.reload()}>
                Retry connection
              </button>
            ) : (
              <a
                className="enterBtn"
                href={signedIn ? "/" : signin}
                target="_top"
              >
                {signedIn
                  ? "Open chat"
                  : hosted
                    ? "Sign in with ChatGPT"
                    : "Sign in to chat"}{" "}
                <ArrowRight size={19} />
              </a>
            )}
            {!signedIn && registration && <p><a className="enterBtn" href="/register">Create account <ArrowRight size={19} /></a></p>}
            {!signedIn && (
              <small>
                By signing in, you agree to the <a href="/?page=terms">Terms</a>{" "}
                and acknowledge the <a href="/?page=privacy">Privacy Policy</a>.
              </small>
            )}
            <div className="coming">
              Mobile app coming soon · App Store &amp; Google Play
            </div>
          </div>
        </div>
      )}
      {page !== "download" && (
        <a className="localLink" href="/?page=download">
          <Download size={16} />
          Download Veyra Local
        </a>
      )}
      <a
        className="echoLink"
        href={discord || "/?page=discord"}
        target="_blank"
        rel="noreferrer"
      >
        <MessagesSquare size={16} />
        <strong>Veyra Echo</strong> · Discord community{" "}
        <ArrowUpRight size={14} />
      </a>
      <div className="entryBase">
        <a href={repo + "#readme"} target="_blank" rel="noreferrer">
          <Code2 size={17} />
          Open-source app · MIT
        </a>
        <a
          className="credit"
          href="https://guns.lol/lowtidecoder"
          target="_blank"
          rel="noreferrer"
        >
          Made with love by LowTideCoder <span aria-hidden="true">♥</span>
        </a>
        <div>
          <a
            style={{ textDecoration: "underline" }}
            target="_blank"
            rel="noreferrer"
            href="/legal.html"
          >
            Legal &amp; privacy
          </a>
          <a href="/?page=terms">Terms of Service</a>
          <a href="/?page=privacy">Privacy Policy</a>
          <a href="/billing.html">Billing &amp; refunds</a>
        </div>
      </div>
    </div>
  );
}
