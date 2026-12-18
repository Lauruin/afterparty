# Text-to-speech on the host (T7.11, D54, D81)

The host screen can read round intros (mode name + one-line rules) and question texts aloud. It is **never required**: all text stays on screen, it is off by default, and it stops on pause, next, skip and mute. Switch it on in the host header ("Voice on" + volume, next to the sound button). Settings live in the host browser (`localStorage` key `afterparty.tts`) and are edited in Studio, card "Read aloud".

## Voices

1. **Robot voice (built in).** Browser Web Speech API (`speechSynthesis`), no download, no license risk. Its output cannot be routed through Web Audio (the API exposes no stream or buffer; open spec issue WebAudio/web-speech-api#69), so the robot character comes from utterance `pitch` (0.35) and `rate` (0.9), not from an effect chain. A voice per language (en, de) can be chosen in Studio; default = the browser's default voice of that language.
2. **Natural voice (optional, local server).** Studio setting "Natural voice server": the base URL of an OpenAI-compatible TTS server. If it fails or does not answer within 10 s (`SERVER_TIMEOUT_MS`) the robot takes over for 60 s, so the game never waits long; a server that needs longer per sentence is too slow for live play (use a GPU or the 0.6B model).

## HTTP contract for the natural voice

The host browser calls the server directly (no proxy in Afterparty):

```
POST {serverUrl}/v1/audio/speech
content-type: application/json

{ "model": "tts-1", "input": "text", "voice": "alloy", "language": "de", "response_format": "wav" }
```

- `model`: the Studio "Server model" field; `{lang}` is replaced by `en` / `de` (for servers that pick the language by model suffix, e.g. `tts-1-{lang}`).
- `voice`: the per-language "Server voice" field (default `alloy`; many servers map OpenAI names to presets).
- `language`: `en` or `de` (servers that do not know the field ignore it).
- Response: audio bytes the browser can play (WAV).
- **CORS**: the server must answer cross-origin requests from the host page (`Access-Control-Allow-Origin`, and the preflight for `content-type: application/json`). A browser reports a CORS failure like an unreachable server. If the host page is served over `https://`, the TTS URL must be `https://` or `http://localhost` too (mixed content).
- No Web Audio effect is applied to the natural voice: it is meant to sound natural.

## Serving Qwen3-TTS locally

Qwen3-TTS (Alibaba Qwen, Apache-2.0) supports German and English. Afterparty bundles no Python; run one of these yourself and paste the URL into Studio (use the "Test server" buttons):

- **vLLM-Omni** (official route, GPU): `uv pip install vllm==0.24.0 --torch-backend=auto && uv pip install vllm-omni`, then `vllm serve Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice --deploy-config vllm_omni/deploy/qwen3_tts.yaml --omni --port 8091 --trust-remote-code --enforce-eager` (versions as documented by Hugging Face speech-to-speech; check the vLLM-Omni README for newer ones). Server URL `http://localhost:8091`. Check `GET /v1/audio/voices` for voice names.
- **groxaxo/Qwen3-TTS-Openai-Fastapi** (community, Apache-2.0; CPU, CUDA, ROCm, Apple Silicon; also the 0.6B CustomVoice model): clone, `./scripts/install.sh`, `./start_server.sh`; default `http://localhost:8880`; `CORS_ORIGINS` defaults to `*`; language by model suffix (`tts-1-de`), so set the model to `tts-1-{lang}`. Voices at `/v1/voices`.
- Qwen3-TTS preset voices (e.g. Vivian, Ryan, Serena, Aiden) are speakers, not languages; the `language` field or the model suffix selects German. `speed` is ignored by Qwen3-TTS.

Verify the license of any other wrapper before recommending it (rule 7). Not allowed or unsuitable (D54): espeak-ng and piper1 (GPL), SAM ports, Kokoro for German.

## Where it lives

`apps/web/src/tts/`: `settings.ts` (parse/normalise, pure), `text.ts` (what is spoken, pure), `queue.ts` (no-overlap queue, pure), `speaker.ts` (engine choice, fallback, mute/off rules), `robot.ts`, `server-voice.ts`, `store.ts` (localStorage + React), `runtime.ts` (the page singleton). Modes call `useReadAloud(props.speak, text)` from `@afterparty/theme` (pop-quiz, boss-battle, fork-in-the-road, confidently-wrong, fake-out, where-do-you-stand, match-up, put-in-order); the round intro is read by `HostRoute` for every mode. Deliberately silent beyond the intro: label-it, spot-the-mistake and piece-together (a slide, no question text) and sketch-it and dont-say-it (the word is secret, golden rule 3). The Studio card says so. `HostRoute` stops the voice when the host screen unmounts.
