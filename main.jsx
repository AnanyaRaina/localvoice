import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowDownUp, AudioLines, Check, ChevronDown, CircleHelp, Globe2,
  Languages, LoaderCircle, Mic, MicOff, MessageCircle, Play, RotateCcw,
  Send, ShieldCheck, Sparkles, Trash2, Volume2, Wifi, WifiOff, X
} from "lucide-react";
import "./styles.css";

const LANGUAGES = [
  { code: "en", label: "English", native: "English", speech: "en-IN" },
  { code: "hi", label: "Hindi", native: "हिन्दी", speech: "hi-IN" },
  { code: "kn", label: "Kannada", native: "ಕನ್ನಡ", speech: "kn-IN" }
];

const SAMPLE = [
  {
    id: "sample-1", speaker: "traveller", source: "en", target: "kn",
    original: "Can you tell me where the nearest bus stop is?",
    translated: "ಹತ್ತಿರದ ಬಸ್ ನಿಲ್ದಾಣ ಎಲ್ಲಿದೆ ಎಂದು ಹೇಳಬಹುದೇ?",
    mode: "sample", time: "10:42"
  },
  {
    id: "sample-2", speaker: "local", source: "kn", target: "en",
    original: "Bus stand illinda eradu kilometre ide.",
    translated: "The bus stand is two kilometres from here.",
    mode: "sample", time: "10:43"
  }
];

function App() {
  const [travellerLang, setTravellerLang] = useState("en");
  const [localLang, setLocalLang] = useState("kn");
  const [messages, setMessages] = useState(SAMPLE);
  const [activeSpeaker, setActiveSpeaker] = useState(null);
  const [draft, setDraft] = useState("");
  const [draftSpeaker, setDraftSpeaker] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ type: "info", text: "Ready when you are. Take turns speaking." });
  const [online, setOnline] = useState(navigator.onLine);
  const [apiStatus, setApiStatus] = useState("checking");
  const [showHelp, setShowHelp] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [lastMode, setLastMode] = useState("demo");
  const recognitionRef = useRef(null);
  const draftRef = useRef(null);

  const traveller = LANGUAGES.find(l => l.code === travellerLang);
  const local = LANGUAGES.find(l => l.code === localLang);

  useEffect(() => {
    const onlineHandler = () => setOnline(true);
    const offlineHandler = () => setOnline(false);
    window.addEventListener("online", onlineHandler);
    window.addEventListener("offline", offlineHandler);
    fetch("/api/health").then(r => r.ok ? r.json() : Promise.reject()).then(data => {
      setApiStatus(data.providerConfigured ? "connected" : "demo");
    }).catch(() => setApiStatus("unavailable"));
    return () => {
      window.removeEventListener("online", onlineHandler);
      window.removeEventListener("offline", offlineHandler);
      recognitionRef.current?.stop?.();
    };
  }, []);

  const languagePair = useMemo(() => `${traveller.label} ↔ ${local.label}`, [traveller, local]);

  function getSpeechRecognition() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function startListening(speaker) {
    if (!online) {
      setNotice({ type: "error", text: "You're offline. Reconnect before starting a new translation." });
      return;
    }
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      setNotice({ type: "error", text: "Voice input isn't supported in this browser. Try Chrome or Edge, or type your sentence below." });
      setDraftSpeaker(speaker);
      setDraft("");
      return;
    }
    recognitionRef.current?.stop?.();
    const language = speaker === "traveller" ? traveller : local;
    const recognition = new SpeechRecognition();
    recognition.lang = language.speech;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 3;
    let finalTranscript = "";
    setActiveSpeaker(speaker);
    setDraftSpeaker(speaker);
    setDraft("");
    setNotice({ type: "listening", text: "Listening… Speak naturally and clearly." });
    recognition.onresult = event => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const phrase = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) finalTranscript += phrase;
        else interim += phrase;
      }
      setDraft(finalTranscript || interim);
    };
    recognition.onerror = event => {
      const message = event.error === "not-allowed"
        ? "Microphone permission is blocked. Allow microphone access in your browser settings."
        : event.error === "no-speech"
          ? "I couldn't hear speech. Move closer to the microphone and try again."
          : event.error === "network"
            ? "Speech recognition needs a network connection. Please check your internet."
            : "I couldn't understand that clearly. Could you please repeat?";
      setNotice({ type: "error", text: message });
      setActiveSpeaker(null);
    };
    recognition.onend = () => {
      setActiveSpeaker(null);
      setDraft(finalTranscript.trim());
      if (finalTranscript.trim()) setNotice({ type: "success", text: "Check the recognised words, edit if needed, then translate." });
      else setNotice(current => current.type === "listening" ? { type: "error", text: "No clear speech detected. Please try again." } : current);
    };
    recognitionRef.current = recognition;
    try { recognition.start(); }
    catch {
      setActiveSpeaker(null);
      setNotice({ type: "error", text: "The microphone couldn't start. Please retry." });
    }
  }

  function stopListening() {
    recognitionRef.current?.stop?.();
    setActiveSpeaker(null);
  }

  function speak(text, languageCode) {
    if (!("speechSynthesis" in window)) {
      setNotice({ type: "error", text: "Audio playback isn't supported in this browser. You can still read the translation." });
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = LANGUAGES.find(l => l.code === languageCode)?.speech || "en-IN";
    utterance.rate = 0.92;
    utterance.onstart = () => setNotice({ type: "success", text: "Playing translation…" });
    utterance.onerror = () => setNotice({ type: "error", text: "Audio playback failed. Please try again." });
    window.speechSynthesis.speak(utterance);
  }

  async function translateDraft() {
    if (!draft.trim() || !draftSpeaker || busy) return;
    if (!online) {
      setNotice({ type: "error", text: "No internet connection. Translation hasn't been attempted." });
      return;
    }
    const source = draftSpeaker === "traveller" ? travellerLang : localLang;
    const target = draftSpeaker === "traveller" ? localLang : travellerLang;
    setBusy(true);
    setNotice({ type: "loading", text: "Translating your sentence…" });
    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: draft.trim(), source, target })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Translation could not be completed.");
      const item = {
        id: crypto.randomUUID(),
        speaker: draftSpeaker,
        source, target,
        original: draft.trim(),
        translated: data.translatedText,
        mode: data.mode,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };
      setMessages(previous => [...previous, item]);
      setLastMode(data.mode);
      setDraft("");
      setDraftSpeaker(null);
      setNotice({
        type: data.mode === "demo" ? "demo" : "success",
        text: data.mode === "demo"
          ? "Demo translation ready. Connect a translation provider for open-ended sentences."
          : "Translation ready. Tap the speaker to play it aloud."
      });
      if (data.mode !== "demo") speak(data.translatedText, target);
    } catch (error) {
      setNotice({ type: "error", text: error.message || "Translation failed. Please retry." });
    } finally {
      setBusy(false);
    }
  }

  function clearConversation() {
    window.speechSynthesis?.cancel?.();
    setMessages([]);
    setDraft("");
    setDraftSpeaker(null);
    setNotice({ type: "info", text: "Conversation cleared. Start a new conversation whenever you're ready." });
  }

  function loadSamples() {
    setMessages(SAMPLE);
    setNotice({ type: "info", text: "Sample conversation loaded. Try the microphone or edit a sample phrase." });
  }

  function swapLanguages() {
    setTravellerLang(localLang);
    setLocalLang(travellerLang);
    setNotice({ type: "info", text: "Language directions swapped." });
  }

  const browserSpeechSupported = Boolean(getSpeechRecognition());

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="LocalVoice home">
          <span className="brand-mark"><AudioLines size={22} strokeWidth={2.5} /></span>
          <span>local<span>voice</span><small>TRAVEL • CONNECT • UNDERSTAND</small></span>
        </a>
        <div className="top-actions">
          <span className={`connection ${online ? "online" : "offline"}`}><span className="status-dot" />{online ? "Online" : "Offline"}</span>
          <button className="icon-button" onClick={() => setShowHelp(true)} aria-label="Help"><CircleHelp size={19} /></button>
          <button className="icon-button" onClick={() => setShowSettings(true)} aria-label="Settings"><Languages size={19} /></button>
        </div>
      </header>

      <section className="welcome">
        <div className="eyebrow"><Sparkles size={14} /> YOUR POCKET-SIZED TRAVEL COMPANION</div>
        <h1>Every place has a voice.<br /><em>Now you can understand it.</em></h1>
        <p>Speak naturally. We'll help you meet halfway.</p>
      </section>

      <section className="language-card">
        <div className="language-heading">
          <div><span className="section-kicker">YOUR CONVERSATION</span><h2>Choose your languages</h2></div>
          <span className="pair-pill"><Globe2 size={14} /> {languagePair}</span>
        </div>
        <div className="language-selects">
          <label className="language-field">
            <span>TRAVELLER SPEAKS</span>
            <select value={travellerLang} onChange={e => setTravellerLang(e.target.value)}>
              {LANGUAGES.map(lang => <option key={lang.code} value={lang.code}>{lang.native} · {lang.label}</option>)}
            </select>
          </label>
          <button className="swap-button" onClick={swapLanguages} aria-label="Swap languages"><ArrowDownUp size={17} /></button>
          <label className="language-field">
            <span>LOCAL SPEAKS</span>
            <select value={localLang} onChange={e => setLocalLang(e.target.value)}>
              {LANGUAGES.map(lang => <option key={lang.code} value={lang.code}>{lang.native} · {lang.label}</option>)}
            </select>
          </label>
        </div>
        <p className="language-note"><ShieldCheck size={14} /> Your language pair stays visible throughout the conversation.</p>
      </section>

      <section className="talk-section">
        <div className="section-title">
          <div><span className="section-kicker">TWO-WAY TRANSLATION</span><h2>Who's speaking?</h2></div>
          <span className="live-tag"><span /> LIVE CONVERSATION</span>
        </div>
        <div className="mic-grid">
          <div className={`mic-card traveller-card ${activeSpeaker === "traveller" ? "recording" : ""}`}>
            <div className="mic-card-top"><span className="speaker-index">01</span><span className="speaker-language">{traveller.native}</span></div>
            <div className="speaker-icon traveller-icon"><Globe2 size={21} /></div>
            <h3>Traveller speaks</h3>
            <p>Translate {traveller.label} into {local.label}</p>
            <button className={`mic-button ${activeSpeaker === "traveller" ? "is-recording" : ""}`} onClick={() => activeSpeaker === "traveller" ? stopListening() : startListening("traveller")} aria-label={activeSpeaker === "traveller" ? "Stop recording" : "Start traveller recording"}>
              {activeSpeaker === "traveller" ? <MicOff size={26} /> : <Mic size={26} />}
            </button>
            <span className="mic-hint">{activeSpeaker === "traveller" ? "TAP TO STOP" : "TAP TO SPEAK"}</span>
          </div>
          <div className="mic-card local-card">
            <div className="mic-card-top"><span className="speaker-index">02</span><span className="speaker-language">{local.native}</span></div>
            <div className="speaker-icon local-icon"><MessageCircle size={21} /></div>
            <h3>Local speaks</h3>
            <p>Translate {local.label} into {traveller.label}</p>
            <button className="mic-button local-mic" onClick={() => activeSpeaker === "local" ? stopListening() : startListening("local")} aria-label={activeSpeaker === "local" ? "Stop recording" : "Start local recording"}>
              {activeSpeaker === "local" ? <MicOff size={26} /> : <Mic size={26} />}
            </button>
            <span className="mic-hint">{activeSpeaker === "local" ? "TAP TO STOP" : "TAP TO SPEAK"}</span>
          </div>
        </div>

        <div className={`notice notice-${notice.type}`} role="status">
          {notice.type === "loading" ? <LoaderCircle className="spin" size={17} /> : notice.type === "error" ? <WifiOff size={17} /> : notice.type === "listening" ? <AudioLines size={17} /> : <Check size={17} />}
          <span>{notice.text}</span>
        </div>

        {draftSpeaker && (
          <div className="transcript-editor">
            <div className="editor-heading"><div><span className="section-kicker">REVIEW BEFORE SENDING</span><h3>Is this what you said?</h3></div><button className="icon-button" onClick={() => { setDraft(""); setDraftSpeaker(null); }} aria-label="Close transcript"><X size={18} /></button></div>
            <textarea ref={draftRef} value={draft} onChange={e => setDraft(e.target.value)} placeholder="Your recognised words will appear here. You can also type a sentence…" rows={3} />
            <div className="editor-footer">
              <button className="text-button" onClick={() => startListening(draftSpeaker)}><RotateCcw size={15} /> Try again</button>
              <button className="primary-button" disabled={!draft.trim() || busy || !online} onClick={translateDraft}>{busy ? <LoaderCircle className="spin" size={16} /> : <Send size={15} />} Translate</button>
            </div>
          </div>
        )}
      </section>

      <section className="conversation-section">
        <div className="conversation-heading">
          <div><span className="section-kicker">YOUR SHARED MOMENT</span><h2>Conversation</h2></div>
          <div className="conversation-actions">
            <button className="text-button" onClick={loadSamples}>Try demo</button>
            <button className="icon-button" onClick={clearConversation} title="Clear conversation" aria-label="Clear conversation"><Trash2 size={17} /></button>
          </div>
        </div>
        <div className="conversation-list">
          {messages.length === 0 ? (
            <div className="empty-state"><div className="empty-icon"><MessageCircle size={24} /></div><h3>Your conversation starts here</h3><p>Tap either microphone above and say hello. Your translations will appear here.</p></div>
          ) : messages.map(message => {
            const isTraveller = message.speaker === "traveller";
            const sourceName = LANGUAGES.find(l => l.code === message.source)?.label;
            const targetName = LANGUAGES.find(l => l.code === message.target)?.label;
            return (
              <article className={`message-row ${isTraveller ? "from-traveller" : "from-local"}`} key={message.id}>
                <div className="message-avatar">{isTraveller ? <Globe2 size={16} /> : <MessageCircle size={16} />}</div>
                <div className="message-content">
                  <div className="message-meta"><strong>{isTraveller ? "Traveller" : "Local resident"}</strong><span>{sourceName} → {targetName}</span><time>{message.time}</time></div>
                  <div className="bubble original-bubble"><span className="bubble-label">ORIGINAL · {sourceName}</span>{message.original}</div>
                  <div className="bubble translated-bubble"><span className="bubble-label"><Sparkles size={11} /> TRANSLATION · {targetName}</span>{message.translated}
                    <button className="play-button" onClick={() => speak(message.translated, message.target)} aria-label={`Play ${targetName} translation`}><Volume2 size={17} /> <span>Play audio</span></button>
                  </div>
                  {message.mode === "demo" || message.mode === "sample" ? <span className="demo-label">DEMO EXAMPLE</span> : null}
                </div>
              </article>
            );
          })}
          <div className="conversation-end"> <span /> END OF CONVERSATION <span /> </div>
        </div>
      </section>

      <footer className="footer">
        <div className="footer-mark"><AudioLines size={17} /> localvoice</div>
        <span>Made for the moments that bring us closer.</span>
        <button onClick={() => setShowHelp(true)}>How it works</button>
      </footer>

      {showHelp && <div className="modal-backdrop" onClick={() => setShowHelp(false)}><section className="modal" onClick={e => e.stopPropagation()}><button className="modal-close icon-button" onClick={() => setShowHelp(false)}><X size={18} /></button><span className="section-kicker">A LITTLE GUIDE</span><h2>Conversation, made simple.</h2><ol className="help-steps"><li><b>Choose languages</b><span>Select what the traveller and local resident speak.</span></li><li><b>Take turns</b><span>Tap the matching microphone and speak naturally.</span></li><li><b>Check the words</b><span>Edit the recognised speech if anything was misheard.</span></li><li><b>Share the translation</b><span>Tap Translate. Play the translated sentence aloud.</span></li></ol><p className="modal-footnote">Microphone access requires HTTPS (or localhost). Voice recognition availability depends on your browser.</p></section></div>}

      {showSettings && <div className="modal-backdrop" onClick={() => setShowSettings(false)}><section className="modal" onClick={e => e.stopPropagation()}><button className="modal-close icon-button" onClick={() => setShowSettings(false)}><X size={18} /></button><span className="section-kicker">APP STATUS</span><h2>LocalVoice settings</h2><div className="status-line"><span>Connection</span><b className={online ? "good" : "bad"}>{online ? "Online" : "Offline"}</b></div><div className="status-line"><span>Speech recognition</span><b>{browserSpeechSupported ? "Browser supported" : "Not detected"}</b></div><div className="status-line"><span>Translation service</span><b>{apiStatus === "connected" ? "Provider configured" : apiStatus === "demo" ? "Demo mode" : "Unavailable"}</b></div><div className="status-line"><span>Current language pair</span><b>{languagePair}</b></div><p className="modal-footnote">For general-purpose translations, configure LIBRETRANSLATE_URL in your environment. Demo mode only recognises a few example phrases.</p></section></div>}
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
