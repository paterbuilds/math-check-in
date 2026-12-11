---
name: review-sample-questions
description: Use after writing or changing GED diagnostic question templates, before a task review or deploy — generates real sample items and checks wording, read-aloud text and answer choices the way a teacher would.
---

# Review sample questions

Unit tests passed in every case where these problems shipped: "E (empty)" read aloud as "open parenthesis", "3 4/6" (operand not in lowest terms), a repeated worked line, × and ÷ swapped, "the higher/lower" ambiguity. Only looking at real items caught them.

## Steps
1. For each changed template, generate ~20 items over different seeds at choice counts 2, 3 and 4 (a throwaway vitest file or script calling `generateItem` after `registerAllTemplates()`). Print prompt, speak text, choices with error tags, and the correct answer.
2. Read every item and check:
   - **Correct and unambiguous** — exactly one defensible answer; the wording can't be read two ways.
   - **Adult context**, ≤ 40 words, sentence case, no exclamation marks, no childish praise.
   - **Numbers look real** — sensible prices, times, quantities; fractions in the question in lowest terms unless that's the point; no 0 or 1 that trivialises the item.
   - **Read aloud** — speak text is all words: fractions ("three fourths"), mixed numbers ("one and a half"), money ("five dollars and fifty cents"), times ("two forty-five"). No symbols, brackets or "slash".
   - **Choices** — distinct, plausible, each tagged with the right error type; spot-the-mistake shows every line as a choice with none repeated.
   - **No giveaways** — layout or input boxes don't leak the answer's size or form (Ruling R13).
3. Fix generators, add a regression assertion for each class of problem found (property test across seeds), and re-run.
4. Delete the throwaway file. Report: templates checked, items read, problems found and fixed.

The teacher also checks items in the app's teacher preview — mention anything that needs his eye there (e.g. visuals).
