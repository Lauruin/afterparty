# Inbox: put your presentation PDFs here

1. Copy your deck, e.g. `my-talk.pdf`, into this folder. PDFs are gitignored and stay on your machine.
2. Optional: add wishes in `my-talk.instructions.md` next to it (free text), for example:
   `Focus on chapter 3. No drawing games. Audience: first-year students. Write in German.`
3. Ask Claude Code: **"generate a pack from content/inbox/my-talk.pdf"** (skill `generate-pack`).
   The pack appears in `content/packs/my-talk/`.

Tips
- Export from PowerPoint/Keynote/Google Slides as PDF with **text kept as text** (not "print as image"), or labels and "spot the mistake" modes won't work.
- Slide builds/animations are fine; duplicates are detected.
- Max. about 150 slides for a single run.
