import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config();

const app = express();
const port = Number(process.env.PORT || 8080);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(cors());
app.use(express.json({ limit: "1mb" }));

const demoPhrases = {
  "en-kn": [
    [/can you tell me where the nearest bus stop is\??/i, "ಹತ್ತಿರದ ಬಸ್ ನಿಲ್ದಾಣ ಎಲ್ಲಿದೆ ಎಂದು ಹೇಳಬಹುದೇ?"],
    [/how much does this cost\??/i, "ಇದರ ಬೆಲೆ ಎಷ್ಟು?"],
    [/please take me to this location/i, "ದಯವಿಟ್ಟು ನನ್ನನ್ನು ಈ ಸ್ಥಳಕ್ಕೆ ಕರೆದುಕೊಂಡು ಹೋಗಿ."],
    [/thank you/i, "ಧನ್ಯವಾದಗಳು."],
    [/where is the nearest hospital\??/i, "ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆ ಎಲ್ಲಿದೆ?"]
  ],
  "en-hi": [
    [/can you tell me where the nearest bus stop is\??/i, "क्या आप बता सकते हैं कि सबसे नज़दीकी बस स्टॉप कहाँ है?"],
    [/how much does this cost\??/i, "इसकी कीमत कितनी है?"],
    [/please take me to this location/i, "कृपया मुझे इस जगह पर ले चलिए।"],
    [/thank you/i, "धन्यवाद।"],
    [/where is the nearest hospital\??/i, "सबसे नज़दीकी अस्पताल कहाँ है?"]
  ],
  "kn-en": [
    [/ಹತ್ತಿರದ ಬಸ್ ನಿಲ್ದಾಣ ಎಲ್ಲಿದೆ/i, "Where is the nearest bus stop?"],
    [/ಇದರ ಬೆಲೆ ಎಷ್ಟು/i, "How much does this cost?"],
    [/ಧನ್ಯವಾದಗಳು/i, "Thank you."]
  ],
  "hi-en": [
    [/सबसे नज़दीकी बस स्टॉप कहाँ है/i, "Where is the nearest bus stop?"],
    [/इसकी कीमत कितनी है/i, "How much does this cost?"],
    [/धन्यवाद/i, "Thank you."]
  ],
  "kn-hi": [
    [/ಹತ್ತಿರದ ಬಸ್ ನಿಲ್ದಾಣ ಎಲ್ಲಿದೆ/i, "सबसे नज़दीकी बस स्टॉप कहाँ है?"],
    [/ಧನ್ಯವಾದಗಳು/i, "धन्यवाद।"]
  ],
  "hi-kn": [
    [/सबसे नज़दीकी बस स्टॉप कहाँ है/i, "ಹತ್ತಿರದ ಬಸ್ ನಿಲ್ದಾಣ ಎಲ್ಲಿದೆ?"],
    [/धन्यवाद/i, "ಧನ್ಯವಾದಗಳು."]
  ]
};

const languageNames = { en: "English", hi: "Hindi", kn: "Kannada" };

function demoTranslate(text, source, target) {
  const key = `${source}-${target}`;
  const rules = demoPhrases[key] || [];
  for (const [pattern, translation] of rules) {
    if (pattern.test(text.trim())) return translation;
  }
  if (source === target) return text;
  return `[Demo translation] ${text}`;
}

async function translateWithLibre(text, source, target) {
  const base = process.env.LIBRETRANSLATE_URL?.replace(/\/$/, "");
  if (!base) return null;
  const response = await fetch(`${base}/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      q: text,
      source,
      target,
      format: "text",
      ...(process.env.LIBRETRANSLATE_API_KEY ? { api_key: process.env.LIBRETRANSLATE_API_KEY } : {})
    })
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Translation provider returned ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ""}`);
  }
  const data = await response.json();
  if (!data.translatedText) throw new Error("Translation provider returned an empty result.");
  return data.translatedText;
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    app: "LocalVoice",
    translationMode: process.env.TRANSLATION_MODE || "auto",
    providerConfigured: Boolean(process.env.LIBRETRANSLATE_URL)
  });
});

app.post("/api/translate", async (req, res) => {
  const { text, source, target } = req.body || {};
  if (typeof text !== "string" || !text.trim()) {
    return res.status(400).json({ error: "Please provide some recognised speech to translate." });
  }
  if (!["en", "hi", "kn"].includes(source) || !["en", "hi", "kn"].includes(target)) {
    return res.status(400).json({ error: "Choose English, Hindi or Kannada before translating." });
  }
  if (text.length > 2000) return res.status(413).json({ error: "Please keep each message under 2,000 characters." });

  if (source === target) {
    return res.json({ translatedText: text, mode: "same-language", sourceName: languageNames[source], targetName: languageNames[target] });
  }

  const mode = process.env.TRANSLATION_MODE || "auto";
  try {
    if (mode !== "demo" && process.env.LIBRETRANSLATE_URL) {
      const translatedText = await translateWithLibre(text, source, target);
      return res.json({ translatedText, mode: "live", sourceName: languageNames[source], targetName: languageNames[target] });
    }
    return res.json({
      translatedText: demoTranslate(text, source, target),
      mode: "demo",
      sourceName: languageNames[source],
      targetName: languageNames[target],
      note: "Demo mode uses a small set of sample phrases. Connect a translation provider for general-purpose translation."
    });
  } catch (error) {
    return res.status(502).json({ error: `Translation failed: ${error.message}. Please retry or check your translation provider.` });
  }
});

app.use(express.static(path.resolve(__dirname, "../client/dist")));
app.get("*", (_req, res) => {
  res.sendFile(path.resolve(__dirname, "../client/dist/index.html"));
});

app.listen(port, "0.0.0.0", () => {
  console.log(`LocalVoice listening on http://localhost:${port}`);
});
