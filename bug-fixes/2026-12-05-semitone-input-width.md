# Semitone input width

- **Symptoms:** The semitone shift field occupied more toolbar space than needed.
- **Root cause:** Its fixed width was larger than necessary for signed two-digit values.
- **Fix:** Reduce the input width to 3rem on mobile and 3.5rem on desktop, with tighter horizontal padding.
- **Verification:** Confirm the input accepts `-12` and has a narrower rendered width at mobile and desktop sizes.
