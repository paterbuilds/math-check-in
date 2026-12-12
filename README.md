# Math check-in

**Live app:** https://math-check-in.netlify.app

Built by Michael Pater for the GED students he teaches. TypeScript, Preact and Vite, installable as an offline PWA,
with about 2,500 unit and property tests (Vitest, fast-check) and Playwright end-to-end tests. Built with AI coding
agents from written specs and plans, with independent review passes; the specs, plans and decision log are in
`docs/superpowers/`.

A math check-in for adult learners. It runs in Chrome on a Chromebook and works with no internet
once it is installed. Everything a student does stays on that Chromebook. Nothing is sent anywhere.

## What it checks

Eight strands, in this order. A basic calculator is offered only for discounts, sales tax, tips and interest, and
for percent increase and decrease, where the GED allows one.

- **Number sense:** read numbers aloud (a teacher check), write numbers from spoken form, place value, compare and
  order numbers, rounding, number line.
- **Whole-number operations:** addition and subtraction facts, multi-digit addition and
  subtraction, subtracting across zeros, multiplication facts, multi-digit multiplication,
  division facts, long division, order of operations.
- **Fractions:** what a fraction means, fraction of an amount, equivalent fractions, simplify
  fractions, compare fractions, add and subtract with the same denominator, mixed numbers and
  improper fractions, add and subtract with different denominators, add and subtract mixed
  numbers, multiply fractions, divide fractions.
- **Measurement:** tell time, elapsed time, count money, make change, pick a sensible unit,
  customary conversions, metric conversions, read a ruler, read scales and gauges.
- **Decimals:** what a decimal means, compare and order decimals, round decimals, add and subtract
  decimals, multiply decimals, divide decimals, fractions and decimals.
- **Ratios and percents:** ratios, rates and unit price, proportions, what a percent means, percent,
  decimal and fraction, percent of a number, find the percent or the whole, discounts, sales tax,
  tips and interest (calculator), percent increase and decrease (calculator).
- **Negative numbers:** what a negative number means, compare and order negative numbers, absolute value
  and distance, add with negative numbers, subtract with negative numbers, add and subtract signed decimals
  and money, multiply and divide with negative numbers.
- **Exponents and roots:** what a power means, work out powers, square roots, order of operations with
  powers, scientific notation.

Students type fractions on a fraction pad, money on a pad with a fixed `$` and a decimal point,
decimals and percents on the same number pad (percents with a fixed `%`),
negative answers with a “−” key that Negatives items add to the pad,
and times in hour and minute boxes (`__ : __` for a clock time, `__ hours __ minutes` for a length
of time).

## Install it on a Chromebook

1. Open the link to the app in Chrome while the Chromebook is online.
2. Wait a few seconds for the page to load fully.
3. Click the **Install** icon at the right end of the address bar (a small screen with a down arrow),
   then click **Install**.
4. The app now has its own icon in the launcher. Open it from there from now on.

After this first visit the app works with no internet. If the Install icon doesn't show, open the
Chrome menu (three dots) and choose **Cast, save, and share**, then **Install page as app**.

Each Chromebook holds one student. Set up the student and a 4-digit teacher PIN the first time the
app opens.

## If you can't use the link: the single-file version

There is also a version that is one file, `index.html`, which you can copy to a Chromebook
(for example from a USB stick or Google Drive download) and open in Chrome by double-clicking it
in the Files app. It needs no internet at all.

- Open the same file each time, and make backups often (see below).
- Its data is separate from the installed app's data. To move a student between the two, export a
  backup in one and import it in the other.

To make this file from the source code, run `npm run build:single`. The file is
`dist-single/index.html`.

## Back up a student's data

The data lives only on the Chromebook. If the Chromebook is reset, lost, or broken, the data is
gone unless you have a backup. The app reminds you when the last backup is more than 14 days old.

To make a backup:

1. Click **Teacher** and type the teacher PIN.
2. Go to **Export**.
3. If you like, type a password. This locks the backup file so only someone with the password
   can open it.
4. Click **Download backup**. Keep the file somewhere safe, like a USB drive or the school's shared drive.

**If you set a password and lose it, the backup can't be opened. There is no way to recover it.**
Write the password down somewhere safe.

To bring a backup back, on the same or another Chromebook:

1. On a new Chromebook, click **Restore from a backup** on the first screen. Otherwise, click
   **Teacher**, type the PIN, and go to **Export**.
2. Under **Import a backup**, choose the backup file and type its password if it has one.
3. Click **Import**. The app checks the file first, then asks before it replaces anything.
   Nothing on the Chromebook changes until you say yes.

## For developers

- `npm run dev` runs the app locally. `npm run build` makes the installable app in `dist/`.
  `npm run build:single` makes the single file in `dist-single/`.
- `npx vitest run` runs the unit tests. `npm run typecheck` checks types.
- `npx playwright test` runs the browser tests with the Chrome installed on this computer.
  The `built` project builds both versions first, then checks that the app works offline and that
  the single file works when opened from disk.
- `netlify.toml` publishes `dist/`.
