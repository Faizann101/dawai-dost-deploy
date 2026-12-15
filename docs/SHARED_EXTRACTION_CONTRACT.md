# Dawai Dost shared extraction rules (schema v1.0, unchanged)

## Dosage
| Written | Morning | Afternoon | Evening | Night |
|---|---|---|---|---|
| a-b-c | a | b | 0 | c |
| a-b-c-d | a | b | c | d |
| BD | 1 | 0 | 0 | 1 |
| OD | 1 | 0 | 0 | 0 |
| TDS | 1 | 1 | 0 | 1 |
| HS | 0 | 0 | 0 | 1 |

- Shorthand means one unit per intake unless a quantity is written ("2 tablets BD" = 2, 0, 0, 2).
- Zero-fill only a complete schedule. Unknown slot = null, keep the known ones, flag `dosage`.
- Write "?" in `source_line` for an unreadable pattern position.
- Review flags are field-specific and never erase a readable value. "1-0-?" = 1, 0, 0, null.
- A quantity beside a pattern applies to each non-zero position ("2 tablets 1-0-1" = 2, 0, 0, 2).
  If they disagree ("2 tablets 1-0-3"), that slot is null and `dosage` is flagged.
- SOS/PRN: all four null.

## Other
- Days supply, dispense quantity and refills are not a treatment duration.
- Keep the printed medicine name, including a printed "tablet". A leading Tab/Cap/Syp prefix goes to `form`.

## Inputs and the OCR dependency
- Gemini reads the original image.
- Adaption and Rules Parser each interpret the same transcribed prescription text on their own.
  They never receive Gemini's structured JSON, including its `source_line` values.
- The transcript therefore has to come from a separate OCR/transcription step (not yet built).
- A transcription error reaches both readers, so their agreement does not confirm the text.
  They cannot detect what the OCR missed, and their evidence boxes are null.
