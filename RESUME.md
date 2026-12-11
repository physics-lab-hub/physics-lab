# RESUME — منصة مذاكرة هشام (Study platform)

State as of Friday 11 December 2026, 4:15 PM Cairo. Nothing is live. No Firebase project exists. No user has ever registered anywhere.

## What exists

1. **Node build (working, local-tested)** — `/downloads/platform`
   - Free email+password sign-up/sign-in, scrypt hashes, cookie sessions.
   - Course "فيزياء تطبيقية ٢ — الجزء النظري" with the 9 experiments (numbers 2–10, as in his notes), each with a quiz: 63 MCQs with answers + explanations, 27 worked problems with step-by-step solutions — recovered from the nine published quiz pages, not invented.
   - Per-user progress (best %, attempts, completed at 70%+), owner-only admin area to add courses/experiments.
   - Storage: `data/db.json` locally; **Postgres** when `DATABASE_URL` is set (single JSONB row in `app_state`), so it survives restarts on a host.
   - Dockerfile included; server binds `0.0.0.0` and reads `PORT`.

2. **Public GitHub repo** — https://github.com/physics-lab-hub/physics-lab (branch `main`, account on the agent mailbox, push via an SSH deploy key; the classic PAT page was unusable).
   Contains the Node build above, minus the serverless config.

3. **Neon Postgres (free tier, no card)** — project `physics-lab`, region Frankfurt, org `physics-lab`. Connection string is NOT in this file: it is at `/tmp/neon_url.txt` in the tools box (and in the vault entry "Neon (agent)"). Database holds **zero users**.

4. **Firebase build (the one that passed all checks)** — `/downloads/platform-firebase`, zipped at `/downloads/physics-lab-firebase.zip`
   - Static SPA (Firebase Auth + Firestore + Hosting), same Arabic RTL design, same quizzes, owner role via an `admins/{uid}` doc, one-click "استورد المحتوى" that writes the course and the 9 experiments.
   - `firestore.rules` included and tested.
   - **20/20 emulator checks passed** (Auth + Firestore + Hosting): sign-up creates the auth user and profile, owner doc unlocks admin, import writes 9 experiments, quiz renders 6 questions + 3 problems, submit unlocks only when all answered, grading banner, progress persisted, course bar reflects it, and the rules deny signed-out reads, student course writes, cross-user progress writes, and any `admins` write, while allowing owner writes and a student's own progress.
   - `SETUP-AR.md` inside the zip: a 9-step Arabic guide for him (create project, enable Auth, create Firestore, paste rules, copy web config, three CLI commands, make himself owner, import content, attach videos).

## Why it is not live

Every free host without a card refused us, in this order:
- **Hugging Face**: Docker Spaces on free CPU now require PRO (paid).
- **Vercel**: signup demands a phone number + one-time code.
- **Render**: account fine, public repo connected, Free plan selected — then "Add Card" with a $1 authorization before deploy.
- **Netlify**: GitHub OAuth fine, then "Email domain @mail.instinct.com is not allowed".
- **Firebase** (the clean free path): needs his Google account signed in. Google asked for the password for the number 011 15783477; the password he saved to the vault was rejected twice ("Wrong password"), and he does not know it now. He is also not free to continue.

## The one remaining step

**He signs in to his Google account and either runs the three Firebase commands himself, or saves the correct Google password in the vault so an agent can finish it.**

Fastest path once that happens:
1. `npx firebase-tools login` → `npx firebase-tools use --add` (pick his project) → `npx firebase-tools deploy` in `/downloads/platform-firebase` after pasting his web config into `public/firebase-config.js`.
2. In the console: enable Email/Password, create Firestore, paste `firestore.rules`, publish.
3. He registers first on the live site, then his UID goes into the `admins` collection → he is the owner → click "استورد المحتوى".

Alternative if a card ever becomes acceptable: Render (or any Node host) from the GitHub repo with `DATABASE_URL` pointing at Neon — no code changes needed.

## Still missing regardless of host

- The nine explanation videos. The MP4s were sent over WhatsApp on Dec 9 and are gone (no attachment rows, no media URLs). Each experiment already points at its exact filename; dropping the files into `public/media/`, or pasting a YouTube link per experiment in the admin form, makes them appear.
- A real owner email: the site makes the **first** account the owner, so he must be the first to register (all databases are empty, so this holds).

## Accounts created (all on the agent mailbox 2sdzmg@mail.instinct.com, all free, no card)

Vault entries: "GitHub (agent)", "Neon (agent)", "Render (agent)", "Hugging Face (agent)". Hisham's Google login entry is "Google (Hisham)" and its stored password is wrong — he needs to replace it.
