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
import { Home } from "./home";
import release from "../public/release.json";
import { cloudWorkspaceUrl, type Brand } from "./shared";
const repo = "https://github.com/Veyra-AI-Studio/Veyra-AI";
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
  const [username, setUsername] = useState<string>();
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
        const data = (await r.json()) as { scope: string; brand: Brand; registration?: boolean; username?: string };
        if (!active) return;
        setBrand(data.brand);
        setRegistration(data.registration === true);
        setUsername(data.scope !== "guest" ? data.username : undefined);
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
            {username && <a className="entryAccount" href="/" title={'Signed in as ' + username}>{username}</a>}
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
              No Veyra account or subscription required for supported on-device models.
            </p>
            <p className="localMobileNote">This is a desktop download. On iOS or Android, open the separate <a href={cloudWorkspaceUrl}>Veyra Cloud web workspace</a> instead; a Cloud account is required.</p>
            <a className="enterBtn" href={repo + "/releases/tag/v" + release.version}>
              <Download size={19} /> Windows EXE · {release.version}
            </a>
            <small>Windows x64 preview · standalone · signing pending</small>
            <a className="webLink" href={repo + "/releases/tag/v" + release.version}>Matching ZIP and SHA-256 checksums <ArrowUpRight size={15} /></a>
            <small><a href={repo + "/blob/v" + release.version + "/docs/code-signing.md"}>Code signing policy and verification</a></small>
            <a
              className="localLegacyLink"
              href="https://veyra-ai-studio.github.io/Veyra-AI/Veyra-Local.zip"
              download="Veyra-Local.zip"
            >
              <Download size={19} />
              Download Local v1.6.0 ZIP
            </a>
            <small>
              <a
                href={repo + "/releases/tag/v1.6.0"}
                target="_blank"
                rel="noreferrer"
              >
                Published v1.6.0 release notes ↗
              </a>
            </small>
            <small>
              Windows · macOS · Linux &nbsp; / &nbsp; Requires Node.js 24
            </small>
          </div>
          <div className="localSteps">
            <h2>Get started</h2>
            <div className="localWindowsNote"><strong>Windows executable</strong><p>Get the EXE from the matching release. It opens Veyra Local in your browser without needing Node.js. Check the attached SHA-256 and signing status first. Unsigned beta builds may show a Windows security warning. The ZIP remains available for all platforms.</p></div>
            <h3>ZIP installation</h3>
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
              Local chat history stays in this browser. The published Local ZIP
              is a separate version from the hosted app. You can optionally sign in to
              the Render workspace without transferring local chats, keys or settings.
            </p>
            <a className="webLink" href={cloudWorkspaceUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
              Sign in separately to Veyra Cloud (optional) <ArrowRight size={16} />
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
                href="https://render.com/deploy?repo=https://github.com/Veyra-AI-Studio/Veyra-Echo"
              >
                Deploy to Render <ArrowUpRight size={16} />
              </a>
              <a
                className="webLink"
                href="https://github.com/Veyra-AI-Studio/Veyra-Echo"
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
        <Home brand={brand} signin={signin} signedIn={signedIn} registration={registration} error={phase === "error"} hosted={hosted} />
      )}
      <footer className="studioFooter" aria-label="Site footer">
        <div className="footerInner">
          <div className="footerGrid">
            <div className="footerBrand">
              <a className="footerMark" href="/?page=home">
                <img src={logo} alt="" width="36" height="36" />
                <span>{name}<small>OPEN-SOURCE AI</small></span>
              </a>
              <p>Choose the hosted cloud workspace or run Local on your computer. Your models, your choice.</p>
              {page !== "download" && <a className="footerDownload" href="/?page=download"><Download size={16} aria-hidden="true" /> Get Veyra Local <ArrowRight size={15} aria-hidden="true" /></a>}
            </div>
            <nav className="footerGroup" aria-label="Explore Veyra">
              <h2>Explore</h2>
              <a href="/?page=home">Home</a>
              <a href="/?page=status">Service status</a>
              <a href="https://veyra-ai-studio.github.io/Veyra-AI/">Documentation <ArrowUpRight size={13}/></a>
              <a href="https://veyra-ai-studio.github.io/Veyra-AI/api/">Developer API <ArrowUpRight size={13}/></a>
            </nav>
            <nav className="footerGroup" aria-label="Community">
              <h2>Community</h2>
              <a href="/echo.html">Veyra Echo</a>
              <a href={discord || "/?page=discord"}>Discord community <ArrowUpRight size={13}/></a>
              <a href={repo}>Source on GitHub <ArrowUpRight size={13}/></a>
              <a href={repo + "/releases"}>Release notes <ArrowUpRight size={13}/></a>
            </nav>
            <nav className="footerGroup" aria-label="Legal">
              <h2>Legal</h2>
              <a href="/legal.html">Legal &amp; privacy</a>
              <a href="/?page=terms">Terms of Service</a>
              <a href="/?page=privacy">Privacy Policy</a>
              <a href="/billing.html">Billing &amp; refunds</a>
            </nav>
          </div>
          <div className="footerBottom">
            <a href={repo + "/blob/main/LICENSE"}><Code2 size={15} aria-hidden="true" /> MIT licensed · Open source</a>
            <a className="footerCredit" href="https://guns.lol/lowtidecoder">Made with love by LowTideCoder <span aria-hidden="true">♥</span></a>
          </div>
        </div>
      </footer>
    </div>
  );
}
