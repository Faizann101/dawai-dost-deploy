import { lazy, Suspense, useEffect, useState } from "react";
import "./landing.css";

const PillJar = lazy(() => import("./PillJar.jsx"));

const STEPS = [
  ["📷", "Photograph", "The pharmacist photographs the prescription."],
  ["👓", "Read", "Three independent readers analyse it."],
  ["⚑", "Flag", "Any disagreement is raised for pharmacist review."],
  ["✓", "Approve", "The pharmacist verifies and approves."],
  ["◐", "Create", "A multilingual, zero-text medication plan is generated."],
  ["▦", "Scan", "The patient scans the QR sticker and follows the plan."],
];
const SAFETY = [
  ["Approval first", "Nothing reaches a patient until a pharmacist approves it."],
  ["Three readers", "Their agreement informs the pharmacist. It never replaces them."],
  ["Human review", "A person resolves every discrepancy."],
  ["Reviewed voice", "Instructions use reviewed voice templates."],
  ["No reading needed", "Patient instructions use colour, shape, symbol and sound."],
  ["Private references", "Patient references are designed with privacy in mind."],
];
const LANGS = [["en-IN", "English"], ["hi-IN", "हिन्दी"], ["ta-IN", "தமிழ்"]];
const MEDS = [
  { color: "#ff8a66", shape: "50%", time: "🌅", dots: 1, food: "🍽️ ➜ 💊", say: {
    "en-IN": "In the morning, take one tablet after food.",
    "hi-IN": "सुबह खाने के बाद एक गोली लें।",
    "ta-IN": "காலை உணவுக்குப் பிறகு ஒரு மாத்திரை எடுத்துக்கொள்ளுங்கள்." } },
  { color: "#38b6a0", shape: "12px", time: "☀️", dots: 2, food: "💊 ➜ 🍽️", say: {
    "en-IN": "In the afternoon, take two tablets before food.",
    "hi-IN": "दोपहर को खाने से पहले दो गोलियाँ लें।",
    "ta-IN": "மதியம் உணவுக்கு முன் இரண்டு மாத்திரைகள் எடுத்துக்கொள்ளுங்கள்." } },
  { color: "#8f7ae5", shape: "50% 8px", time: "🌙", dots: 1, food: "🍽️ ➜ 💊", say: {
    "en-IN": "At night, take one tablet after food.",
    "hi-IN": "रात को खाने के बाद एक गोली लें।",
    "ta-IN": "இரவு உணவுக்குப் பிறகு ஒரு மாத்திரை எடுத்துக்கொள்ளுங்கள்." } },
];

const scrollToId = (id) => (e) => {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
};

function Plan() {
  const [lang, setLang] = useState("en-IN");
  const [done, setDone] = useState({});
  const speak = (text) => {
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    speechSynthesis.speak(u);
  };
  return (
    <div>
      <div className="dd-langs">
        {LANGS.map(([code, name]) => (
          <button key={code} aria-pressed={lang === code} onClick={() => setLang(code)}>{name}</button>
        ))}
      </div>
      <div className="dd-phone" id="plan">
        {MEDS.map((m, i) => (
          <div className="dd-med" key={i} style={{ "--c": m.color }}>
            <span aria-hidden="true">{m.time}</span>
            <i style={{ borderRadius: m.shape }} />
            <span className="dd-dots" aria-label={m.say["en-IN"]}>{"●".repeat(m.dots)}</span>
            <span aria-hidden="true">{m.food}</span>
            <button aria-label="Play instruction" onClick={() => speak(m.say[lang])}>🔊</button>
            <button aria-label="Confirm dose" aria-pressed={!!done[i]} onClick={() => setDone({ ...done, [i]: !done[i] })}>✓</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Mission() {
  const [pick, setPick] = useState(null);
  return (
    <div className="dd-y2k">
      <b>Medicine Mission</b>
      {pick === null && <span className="dd-timer" aria-hidden="true" />}
      <p>When do you take the coral round tablet?</p>
      <div>
        {["🌅", "☀️", "🌙"].map((s, i) => (
          <button key={s} aria-label={["Morning", "Afternoon", "Night"][i]} onClick={() => setPick(i)}>{s}</button>
        ))}
      </div>
      <p aria-live="polite">{pick === null ? "Tap a symbol" : pick === 0 ? "★ Mission complete ★" : "Try again. Listen to the plan above."}</p>
    </div>
  );
}

export default function LandingPage({ dashboardPath = "#/dashboard" }) {
  useEffect(() => {
    window.scrollTo(0, 0);
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))),
      { rootMargin: "0px 0px -8% 0px" }
    );
    document.querySelectorAll(".dd .rv").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <main className="dd">
      <nav className="dd-top" aria-label="Main">
        <b>✚ Dawai Dost</b>
        <a href="#how" onClick={scrollToId("how")}>How it works</a>
        <a href="#verify" onClick={scrollToId("verify")}>Verification</a>
        <a href="#patient" onClick={scrollToId("patient")}>Patients</a>
        <a href="#safety" onClick={scrollToId("safety")}>Safety</a>
        <a className="dd-go" href={dashboardPath}>Pharmacist dashboard</a>
      </nav>
      <header className="dd-hero">
        <div>
          <h1>Healthcare instructions. Understood by everyone.</h1>
          <p className="dd-lead">Dawai Dost turns prescriptions into visual, voice-guided medication plans, checked and approved by a pharmacist.</p>
          <a className="dd-btn" href="#problem" onClick={scrollToId("problem")}>Discover Dawai Dost</a>
          <a className="dd-btn ghost" href="#how" onClick={scrollToId("how")}>How it works</a>
          <ul><li>Pharmacist verified</li><li>Multilingual voice</li><li>Zero-text patient instructions</li></ul>
        </div>
        <Suspense fallback={<div className="dd-jar dd-loading" aria-label="Loading" />}><PillJar /></Suspense>
      </header>

      <section id="problem" className="sand">
        <h2 className="rv">A prescription is only useful if it can be understood.</h2>
        <div className="dd-grid">
          <article className="rv"><p className="dd-scrawl">Tab. ~~~ 1-0-1 a/c × 5/7</p><h3>Handwriting and shorthand</h3><p>Hurried strokes and clinical codes leave families guessing.</p></article>
          <article className="rv"><p className="dd-scrawl">दवा? மருந்து? Medicine?</p><h3>Language and literacy</h3><p>Printed advice fails when it is in the wrong language, or when reading is hard.</p></article>
          <article className="rv"><p className="dd-scrawl">💊 💊 💊 ❓</p><h3>Look-alike confusion</h3><p>Several similar strips make it easy to mix up time, amount or food.</p></article>
        </div>
      </section>

      <section id="how">
        <h2 className="rv">From paper to a plan</h2>
        <ol className="dd-steps">
          {STEPS.map(([icon, title, text]) => (
            <li className="rv" key={title}><span aria-hidden="true">{icon}</span><h3>{title}</h3><p>{text}</p></li>
          ))}
        </ol>
      </section>

      <section className="sand" id="verify">
        <h2 className="rv">Three readers. One pharmacist decides.</h2>
        <div className="dd-grid rv">
          {[["Gemini Vision", "1 tablet, night", false], ["Adaption Model", "1 tablet, night", false], ["Rules Parser", "1 tablet, morning", true]].map(([name, read, flag]) => (
            <article key={name} className={flag ? "flag" : ""}><h3>{name}</h3><p>{read}</p><b>{flag ? "⚑ Disagrees" : "✓ Agrees"}</b></article>
          ))}
        </div>
        <p className="dd-verdict rv">Example: the timing is flagged, and the pharmacist checks the original. AI never approves a prescription on its own.</p>
      </section>

      <section className="dd-split" id="patient">
        <div className="rv"><h2>No reading required</h2><p>Each medicine has its own colour and shape. Pick a language, tap the speaker, then confirm the dose.</p></div>
        <Plan />
      </section>

      <section className="sand dd-split">
        <div className="dd-strip rv">
          {Array.from({ length: 8 }, (_, i) => <i key={i} />)}
          <span className="dd-beam" aria-hidden="true" />
          <a href="#plan" onClick={scrollToId("plan")} className="dd-qr" aria-label="Demo scan: open the medication plan" />
        </div>
        <div className="rv"><h2>The sticker is the doorway</h2><p>The pharmacist places a QR sticker on the strip. Scanning it opens that patient's plan. Tap the sample code to try the journey.</p></div>
      </section>

      <section className="dd-split">
        <div className="rv"><h2>A 20-second teach-back</h2><p>A quick game lets patients show they know when to take their medicine.</p></div>
        <Mission />
      </section>

      <section className="sand" id="users">
        <h2 className="rv">Built around three people</h2>
        <div className="dd-users">
          <article className="rv pharm"><h3>Pharmacist</h3><p>Verify prescriptions, resolve discrepancies, generate patient plans and create stickers.</p></article>
          <article className="rv pat"><h3>Patient</h3><p>Follow simple visuals, hear guidance in your language and confirm each dose.</p></article>
          <article className="rv care"><h3>Caregiver</h3><p>Monitor adherence and get notified of missed doses.</p><p aria-label="Sample week with one missed dose">🟢 🟢 🟢 🟠 🟢 🟢 ⚪</p></article>
        </div>
      </section>

      <section id="safety">
        <h2 className="rv">Safety and trust</h2>
        <dl className="dd-grid">
          {SAFETY.map(([t, d]) => <div className="rv" key={t}><dt>{t}</dt><dd>{d}</dd></div>)}
        </dl>
      </section>

      <section className="dd-final">
        <h2 className="rv">Better understanding. Safer medication journeys.</h2>
        <p>Explore the Dawai Dost pharmacist experience.</p>
        <a className="dd-btn big" href={dashboardPath}>CONTINUE TO PHARMACIST DASHBOARD →</a>
        <footer><span>✚ Dawai Dost</span><nav><a href="#how" onClick={scrollToId("how")}>How it works</a><a href="#safety" onClick={scrollToId("safety")}>Safety</a><a href={dashboardPath}>Dashboard</a></nav></footer>
      </section>
    </main>
  );
}
