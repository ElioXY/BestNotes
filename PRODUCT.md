# BestNotes

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

BestNotes is one product on three platforms: an installable PWA plus iOS and Android shells built with Capacitor. The shells load the same web UI, so the warm visual language stays shared across platforms.

## Stack

Existing codebase: React 19, TypeScript, Vite, Zustand, IndexedDB (`idb-keyval`), `pdfjs-dist` and `pdf-lib`, bundled Quicksand and Caveat fonts, Capacitor 9 shells. Rust sync server under `server/`; no new dependencies were added for the student layer.

## Users

Students who take handwritten notes in class, annotate PDF handouts, and prepare for exams on a tablet, phone or laptop. They work in short bursts between classes, so the app must open straight into their notebooks and make the next study task obvious.

## Product Purpose

BestNotes is a GoodNotes-style note-taking app that keeps the handwriting engine local and fast. Success means a student can start from a template, write and draw with ink tools, add handwritten text, annotate PDFs, and find all of it again after reloading or reopening the app.

## Positioning

A local-first, GoodNotes-style notebook with a built-in student study layer: ready-made student templates, a device-only study agenda and a 25/5 focus timer sit beside the notebook shelf. No account wall, no ads, no tracking.

## Operating Context

Used on tablets with a stylus, phones with touch, and desktop browsers. Students import class PDFs, write over handouts, keep notebooks in folders, search page text, and study in short sessions between classes. Cloud sync is optional and covers only the library payload.

## Capabilities and Constraints

- Capture: pen, highlighter, eraser, lasso, shapes, text items, images, stickers, voice notes and document scan.
- Student layer: six quick-start templates (Cornell, class notes, weekly planner, vocabulary, exam prep, maths practice), plus a blank notebook.
- Organisation: folders, favourites, title search, accent-insensitive search, grid/compact/list views.
- PDF: local import, annotation, page navigation, pen/eye toggle over PDF pages, export.
- Study agenda: tasks and exams stored on-device in preferences (`bestnotes.tasks.v1`); it stays out of the synced library.
- AI: optional bring-your-own-key chat with notebook context; no hosted keys.
- Out of scope for this version: shared notebooks, class groups, audio transcription, spaced repetition.

## Brand Commitments

Name: BestNotes. Voice: friendly, brief Spanish for students. Visual direction is recorded in `DESIGN.md`.

## Evidence on Hand

- Source in `src/`; handwriting engine in `src/ink/engine.ts`, paper in `src/ink/paper.ts`.
- Student model, templates and actions in `src/study/`; agenda store in `src/store/tasks.ts`.
- Unit test for study helpers in `tests/study/model.test.ts`.
- Offline fonts in `src/assets/fonts/` (Quicksand and Caveat, SIL OFL).
- `README.md` for build and sync details.
- Absent: real user testimonials, usage analytics, press or paid plans. Do not invent them.

## Product Principles

1. Notes first: opening the app lands on the notebook shelf, and writing must stay fast and offline.
2. Local-first: notes, PDFs and the study agenda stay on the device until the student enables sync.
3. Calm study desk: warm paper tones and a handwritten accent, never noisy or gamified.
4. Small complete changes: keep the GoodNotes-style editor familiar and add only what a student needs now.
5. Accessible by default: visible focus, readable contrast, large touch targets and reduced motion.

## Accessibility & Inclusion

Spanish UI with clear labels. Body text keeps AA contrast in light and dark themes. Controls expose Spanish `aria-label`s and pressed/checked states. Motion respects `prefers-reduced-motion`.
