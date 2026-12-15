# Benchmark on 102 held-out lines

Counts are x/n. Silent-wrong = answered, not flagged, wrong.

| System | Model | Field exact | Line exact | Silent-wrong fields | Lines with a silent error | Flag precision | Flag recall | Invalid |
|---|---|---|---|---|---|---|---|---|
| rules_parser | rules_parser (code) | 1011/1122 | 75/102 | 3/1122 | 3/102 | 58/69 | 58/58 | 0/102 |
| base_model | Qwen/Qwen3.5-2B | 203/1122 | 0/102 | 0/1122 | 0/102 | 58/102 | 58/58 | 102/102 |
| gemini_zero_shot | gemini-3.5-flash-lite | 602/1122 | 3/102 | 59/1122 | 43/102 | 53/70 | 53/58 | 49/102 |
| gemini_few_shot | gemini-3.5-flash-lite | 1092/1122 | 88/102 | 20/1122 | 9/102 | 52/54 | 52/58 | 1/102 |
| fine_tuned | Adaption fine-tune of Qwen/Qwen3.5-2B (adaption_weights) | 940/1122 | 43/102 | 87/1122 | 44/102 | 51/72 | 51/58 | 11/102 |

## Deployed design: fine-tune + Gemini few-shot + rules parser, agreement gate

- Fields auto-accepted: 726/1122
- Of those, correct: 726/726
- **Silent-wrong (accepted but wrong): 0/1122**
- Fields sent to the pharmacist: 396/1122
- Lines with at least one field for the pharmacist: 94/102

## Per language (field exact / silent-wrong)

| System | en | hi | ta | mixed |
|---|---|---|---|---|
| rules_parser | 547/572 · 2 | 219/264 · 0 | 235/275 · 0 | 10/11 · 1 |
| base_model | 120/572 · 0 | 35/264 · 0 | 45/275 · 0 | 3/11 · 0 |
| gemini_zero_shot | 269/572 · 22 | 137/264 · 13 | 190/275 · 22 | 6/11 · 2 |
| gemini_few_shot | 556/572 · 13 | 259/264 · 5 | 267/275 · 2 | 10/11 · 0 |
| fine_tuned | 500/572 · 48 | 209/264 · 15 | 221/275 · 23 | 10/11 · 1 |

## Five worst misses per system

**rules_parser**
- `Cap Sporlac 1 Q12H x 5 days` silent: ['medicine_name']; got {'medicine_name': 'Sporlac 1'} expected {'medicine_name': 'Sporlac'}
- `Tab Duolin 0-0-1 सुबह भी x 7 days` silent: ['dosage.morning']; got {'dosage.morning': 0.0} expected {'dosage.morning': None}
- `Tab Vomikind 4 SOS iravu 1` silent: ['as_needed']; got {'as_needed': True} expected {'as_needed': None}
- `TAB Cilacar 10 सुबह 2, रात 2 खाने से पहले x 21 days` silent: none; got {'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None, 'as_needed': None} expected {'dosage.morning': 2.0, 'dosage.afternoon': 0.0, 'dosage.evening': 0.0, 'dosage.night': 2.0, 'as_needed': False}
- `Syrup Ibugesic Plus 5 ml morning + 5 ml afternoon + 5 ml night sapadukku apram` silent: none; got {'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None, 'as_needed': None} expected {'dosage.morning': 5.0, 'dosage.afternoon': 5.0, 'dosage.evening': 0.0, 'dosage.night': 5.0, 'as_needed': False}

**base_model**
- `Tablet Cefixime 200mg 1-x-1-x உணவுக்குப் பின் x 3 days` silent: none; got {'medicine_name': None, 'form': None, 'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None, 'dose_unit': None, 'food_relation': None, 'duration_days': None, 'as_needed': None} expected {'medicine_name': 'Cefixime 200mg', 'form': 'tablet', 'dosage.morning': 1.0, 'dosage.afternoon': 0.0, 'dosage.evening': 1.0, 'dosage.night': 0.0, 'dose_unit': 'tablet', 'food_relation': 'after_food', 'duration_days': 3, 'as_needed': False}
- `Tab. Gluconorm G1 BD bhojan ke baad x 1 week` silent: none; got {'medicine_name': None, 'form': None, 'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None, 'dose_unit': None, 'food_relation': None, 'duration_days': None, 'as_needed': None} expected {'medicine_name': 'Gluconorm G1', 'form': 'tablet', 'dosage.morning': 1.0, 'dosage.afternoon': 0.0, 'dosage.evening': 0.0, 'dosage.night': 1.0, 'dose_unit': 'tablet', 'food_relation': 'after_food', 'duration_days': 7, 'as_needed': False}
- `Cap. Supradyn 1-0-0-1 sapadukku apram (15 days)` silent: none; got {'medicine_name': None, 'form': None, 'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None, 'dose_unit': None, 'food_relation': None, 'duration_days': None, 'as_needed': None} expected {'medicine_name': 'Supradyn', 'form': 'capsule', 'dosage.morning': 1.0, 'dosage.afternoon': 0.0, 'dosage.evening': 0.0, 'dosage.night': 1.0, 'dose_unit': 'capsule', 'food_relation': 'after_food', 'duration_days': 15, 'as_needed': False}
- `TAB Cilacar 10 सुबह 2, रात 2 खाने से पहले x 21 days` silent: none; got {'medicine_name': None, 'form': None, 'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None, 'dose_unit': None, 'food_relation': None, 'duration_days': None, 'as_needed': None} expected {'medicine_name': 'Cilacar 10', 'form': 'tablet', 'dosage.morning': 2.0, 'dosage.afternoon': 0.0, 'dosage.evening': 0.0, 'dosage.night': 2.0, 'dose_unit': 'tablet', 'food_relation': 'before_food', 'duration_days': 21, 'as_needed': False}
- `Tablet Olmezest 20 x-1-x before food x 1 wk` silent: none; got {'medicine_name': None, 'form': None, 'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None, 'dose_unit': None, 'food_relation': None, 'duration_days': None, 'as_needed': None} expected {'medicine_name': 'Olmezest 20', 'form': 'tablet', 'dosage.morning': 0.0, 'dosage.afternoon': 1.0, 'dosage.evening': 0.0, 'dosage.night': 0.0, 'dose_unit': 'tablet', 'food_relation': 'before_food', 'duration_days': 7, 'as_needed': False}

**gemini_zero_shot**
- `Syp Delcon TDS x 5 d` silent: ['dosage.morning', 'dosage.afternoon', 'dosage.evening', 'dosage.night']; got {'dosage.morning': 1.0, 'dosage.afternoon': 1.0, 'dosage.evening': 0.0, 'dosage.night': 1.0, 'dose_unit': 'ml'} expected {'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None, 'dose_unit': None}
- `Tablet Ibuprofen 400 mg kaalai 1, maalai 1 sapadukku munnadi (7 days)` silent: ['medicine_name', 'dosage.evening', 'dosage.night', 'max_per_day']; got {'medicine_name': 'Ibuprofen', 'dosage.evening': 0.0, 'dosage.night': 1.0, 'max_per_day': 2.0} expected {'medicine_name': 'Ibuprofen 400 mg', 'dosage.evening': 1.0, 'dosage.night': 0.0, 'max_per_day': None}
- `Tab Duolin 0-0-1 सुबह भी x 7 days` silent: ['food_relation', 'max_per_day']; got {'form': 'inhaler', 'dosage.morning': 0.0, 'dose_unit': 'puff', 'food_relation': 'any', 'max_per_day': 1.0} expected {'form': 'tablet', 'dosage.morning': None, 'dose_unit': 'tablet', 'food_relation': None, 'max_per_day': None}
- `Cap. Supradyn 1-0-0-1 sapadukku apram (15 days)` silent: ['medicine_name', 'max_per_day']; got {'medicine_name': 'Cap. Supradyn', 'max_per_day': 2.0} expected {'medicine_name': 'Supradyn', 'max_per_day': None}
- `Tab Rosuvastatin 10 mg 0-0-0-1 bhojan ke baad (3 days)` silent: ['medicine_name', 'max_per_day']; got {'medicine_name': 'Rosuvastatin', 'max_per_day': 1.0} expected {'medicine_name': 'Rosuvastatin 10 mg', 'max_per_day': None}

**gemini_few_shot**
- `Tab Calpol 500 thrice daily x 3 days` silent: ['dosage.morning', 'dosage.afternoon', 'dosage.evening', 'dosage.night']; got {'dosage.morning': 1.0, 'dosage.afternoon': 1.0, 'dosage.evening': 0.0, 'dosage.night': 1.0} expected {'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None}
- `Syp Delcon TDS x 5 d` silent: ['dosage.morning', 'dosage.afternoon', 'dosage.evening', 'dosage.night']; got {'dosage.morning': 1.0, 'dosage.afternoon': 1.0, 'dosage.evening': 0.0, 'dosage.night': 1.0} expected {'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None}
- `SYP Levolin 5 ml BD x 7 days` silent: ['medicine_name', 'dosage.morning', 'dosage.night']; got {'medicine_name': 'Levolin 5 ml', 'dosage.morning': 1.0, 'dosage.night': 1.0} expected {'medicine_name': 'Levolin', 'dosage.morning': 5.0, 'dosage.night': 5.0}
- `Cap. Sporlac subah 1, shaam 1 x30d` silent: ['dosage.evening', 'dosage.night']; got {'dosage.evening': 0.0, 'dosage.night': 1.0} expected {'dosage.evening': 1.0, 'dosage.night': 0.0}
- `SYP Levolin subah 5 ml, shaam 5 ml any time x10d` silent: ['dosage.evening', 'dosage.night']; got {'dosage.evening': 0.0, 'dosage.night': 5.0} expected {'dosage.evening': 5.0, 'dosage.night': 0.0}

**fine_tuned**
- `Syp Delcon TDS x 5 d` silent: ['medicine_name', 'form', 'dosage.morning', 'dosage.afternoon', 'dosage.evening', 'dosage.night', 'dose_unit']; got {'medicine_name': 'Delcon TDS', 'form': 'tablet', 'dosage.morning': 0.0, 'dosage.afternoon': 0.0, 'dosage.evening': 0.0, 'dosage.night': 1.0, 'dose_unit': 'tablet'} expected {'medicine_name': 'Delcon', 'form': 'syrup', 'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None, 'dose_unit': None}
- `Cap Sporlac 1 Q12H x 5 days` silent: ['medicine_name', 'dosage.morning', 'dosage.afternoon', 'dosage.evening', 'dosage.night']; got {'medicine_name': 'Sporlac 1', 'dosage.morning': 1.0, 'dosage.afternoon': 0.0, 'dosage.evening': 1.0, 'dosage.night': 0.0} expected {'medicine_name': 'Sporlac', 'dosage.morning': None, 'dosage.afternoon': None, 'dosage.evening': None, 'dosage.night': None}
- `Tab. Duolin x - 1 - x சாப்பிட்ட பின் for 15 days` silent: ['medicine_name', 'dosage.morning', 'dosage.afternoon', 'dosage.night']; got {'medicine_name': 'Duolin x', 'dosage.morning': 1.0, 'dosage.afternoon': 0.0, 'dosage.night': 1.0} expected {'medicine_name': 'Duolin', 'dosage.morning': 0.0, 'dosage.afternoon': 1.0, 'dosage.night': 0.0}
- `TAB Olmezest 20 1-x-x x 7 d` silent: ['medicine_name', 'dosage.morning', 'dosage.afternoon', 'food_relation']; got {'medicine_name': 'Olmezest', 'dosage.morning': 0.0, 'dosage.afternoon': 1.0, 'food_relation': 'after_food'} expected {'medicine_name': 'Olmezest 20', 'dosage.morning': 1.0, 'dosage.afternoon': 0.0, 'food_relation': None}
- `Tab Olmezest 20 1 - 1 - 1 (15 days)` silent: ['medicine_name', 'dosage.morning', 'dosage.afternoon', 'dosage.night']; got {'medicine_name': 'Olmezest', 'dosage.morning': 20.0, 'dosage.afternoon': 0.0, 'dosage.night': 20.0} expected {'medicine_name': 'Olmezest 20', 'dosage.morning': 1.0, 'dosage.afternoon': 1.0, 'dosage.night': 1.0}
