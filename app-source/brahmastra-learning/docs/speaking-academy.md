# Speaking Academy: deployment and privacy

The course includes 50 bilingual lessons at five levels. Self-practice uses browser microphone capture, local WAV conversion and device speech synthesis; no AI request or audio upload occurs. Signed-in learners may mark a recorded lesson as self-practised. This does not confer an AI grade or change a leaderboard.

The `speaking-lab` Edge Function uses the existing server-side Gemini quota guard. The cloud status call is authenticated and reports whether the provider has been configured for this use. Audio is accepted only when both server-side environment variables are true:

- `SPEAKING_AI_APPROVED`: the operator has verified that the app and its audience meet the provider's eligibility and usage terms (including the under-18 restriction).
- `SPEAKING_AI_PAID_AUDIO_CONFIRMED`: the actual Gemini project/key used for this workload is associated with active billing and approved for audio-data processing.

Do not set these switches simply to bypass a disabled UI. They are operator attestations, not automated billing, age, or legal verification. Do not send actual learner voice to an unpaid service. Review the entire app's existing AI features separately if the audience may include minors. See https://ai.google.dev/gemini-api/terms.

Each cloud request also requires an adult declaration and explicit consent. The server validates a 1–30 second 16 kHz PCM WAV, authenticates the learner, enforces a 60-second gap and five requests per rolling 24 hours, and retains the shared project quota limit. The user should avoid personal details. The app stores only topic, language, activity dates and qualitative grammar/clarity/task states. Audio, transcripts and detailed feedback are not persisted by Brahmastra. Provider processing and retention are governed by provider terms. Model-generated transcripts and coaching are approximate; they are not certified pronunciation or proficiency assessments.

Role-play is guided scenario practice with a model-generated follow-up question when cloud feedback is available, not a continuous live voice call. Course levels are self-paced, not locked by AI scores. All 50 lessons can be accessed without paid AI; signing in and saving progress still require connectivity.

Before activating cloud audio, verify real short synthetic audio on the approved project, then test microphone permissions, capture, audio playback, and speech synthesis on supported Android/iOS/desktop browsers. Chromium regression tests use simulated audio and mock feedback; they do not establish live Gemini quality.
