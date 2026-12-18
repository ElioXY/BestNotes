---
name: BestNotes
description: Warm study desk — cream paper, ink text and an amber highlighter, with GoodNotes-style covers and editor chrome.
colors:
  paper: "#F8F2E7"
  surface: "#FFFEFB"
  elevated: "#FFFDF9"
  ink: "#241C14"
  ink-secondary: "#655746"
  ink-tertiary: "#8C7F70"
  accent: "#B45309"
  accent-strong: "#92400E"
  amber: "#D97706"
  amber-soft: "#FBEBD0"
  danger: "#C2410C"
  gn-blue: "#2F5DA8"
  gn-canvas: "#EFE8DA"
  dark-paper: "#14110D"
  dark-surface: "#1E1913"
  dark-ink: "#F4ECDD"
  dark-accent: "#F0A64B"
typography:
  display:
    fontFamily: "Quicksand, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.6px"
  body:
    fontFamily: "Quicksand, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.4
  hand:
    fontFamily: "Caveat, 'Bradley Hand', 'Segoe Print', cursive"
    fontSize: "1.4375rem"
    fontWeight: 600
    lineHeight: 1
rounded:
  sm: "10px"
  md: "16px"
  lg: "24px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "#FFFDF9"
    rounded: "{rounded.pill}"
    padding: "0 16px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "18px 16px 14px"
---

# BestNotes Design System

<!-- impeccable:design-map -->
Name: BestNotes
Colors: paper #F8F2E7, surface #FFFEFB, elevated #FFFDF9, ink #241C14, ink-secondary #655746, ink-tertiary #8C7F70, accent #B45309, accent-strong #92400E, amber #D97706, amber-soft #FBEBD0, danger #C2410C, gn-blue #2F5DA8, gn-canvas #EFE8DA (+4 more in the frontmatter)
Fonts: Quicksand (display, body); Caveat (hand)
Type sizes: display 1.75rem, body 1rem, hand 1.4375rem
Spacing: xs 4px, sm 8px, md 16px, lg 24px
Radius: sm 10px, md 16px, lg 24px, pill 999px
Don't:
- Don't add emoji as UI icons.
- Don't replace the warm paper palette or bundled fonts with cold grey defaults.
- Don't add features outside the student note-taking scope.
Do:
- Do keep body text at AA contrast on `#F8F2E7` in both themes.
- Do use Lucide icons for UI actions and reserve Caveat for short accents.
- Do keep touch targets at least 44 px on primary mobile actions.
- Do respect `prefers-reduced-motion`.
Components (5): Template shelf, StudyAgenda, FocusTimer, Dialogs and menus, Editor tools
Map: src/styles/global.css
Full: .impeccable/design-full.md (read a section when you need its detail)
