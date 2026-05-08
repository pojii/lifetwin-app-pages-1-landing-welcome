# LifeTwin Input Fields

เอกสารนี้อธิบาย input fields หลักที่ LifeTwin ใช้สำหรับสร้าง personal baseline, ตรวจจับ lifestyle drift, หา possible trigger, แนะนำ micro-action และเรียนรู้ว่า action ไหนช่วย user คนนั้นจริง

LifeTwin ไม่ใช้ข้อมูลเหล่านี้เพื่อวินิจฉัยโรค แต่ใช้เพื่อ wellness insight และ prevention-oriented lifestyle feedback เท่านั้น

## 1. Profile / Onboarding Fields

ข้อมูลพื้นฐานของ user เพื่อให้ระบบเข้าใจ context ก่อนสร้าง baseline

| Field | Type | คืออะไร | ใช้ทำอะไร |
|---|---|---|---|
| `birth_date` | date | วันเกิดของ user เช่น `1998-07-12` | ใช้คำนวณอายุ แทนการเก็บ `age` ตรง ๆ เพราะอายุเปลี่ยนตามเวลา |
| `gender` | string | เพศของ user เช่น male, female, non_binary, prefer_not_to_say | ใช้เป็น context พื้นฐาน ไม่ควรใช้ตัดสินสุขภาพแบบเหมารวม |
| `height` | number | ส่วนสูงของ user เช่น 170 cm | ใช้ร่วมกับน้ำหนักเพื่อดู body context เช่น BMI หรือ weight trend |
| `weight` | number | น้ำหนักของ user เช่น 68 kg | ใช้ดู metabolic trend และ weight drift เมื่อเทียบกับ baseline |
| `target_group` | string | กลุ่มผู้ใช้ เช่น office worker, student, shift worker | ใช้ปรับ insight และ micro-action ให้เข้ากับ lifestyle ของ user |
| `main_concern` | string | เรื่องหลักที่ user อยากโฟกัส เช่น sleep, stress, low_activity, weight, blood_pressure | ใช้จัด priority ของ insight และ recommendation |
| `has_wearable` | boolean | user มี wearable device หรือไม่ | ถ้ามี wearable ระบบใช้ข้อมูลจริง ถ้าไม่มีอาจใช้ manual input หรือ mock data |

ตัวอย่าง `main_concern` ที่แนะนำ:

```ts
main_concern:
  | "sleep"
  | "stress"
  | "low_activity"
  | "weight"
  | "blood_pressure"
  | "energy_fatigue"
  | "caffeine"
  | "sugar_intake"
  | "salt_intake"
  | "general_wellness"
```

## 2. Wearable / Body Signal Fields

ข้อมูลจาก wearable device หรือ mock wearable data ใช้ดูว่าร่างกายของ user เริ่มเบี่ยงจาก baseline ส่วนตัวหรือไม่

| Field | Type | คืออะไร | ใช้ทำอะไร |
|---|---|---|---|
| `sleep_duration` | number | ระยะเวลานอนทั้งหมด เช่น 6.4 ชั่วโมง | ใช้ดู sleep debt, fatigue, recovery และ sleep drift |
| `sleep_start_time` | time | เวลาที่เริ่มนอน เช่น `00:55` | ใช้ดูว่านอนดึกขึ้นไหม หรือ circadian rhythm เริ่ม drift หรือไม่ |
| `resting_hr` | number | Resting Heart Rate หรืออัตราการเต้นหัวใจตอนพัก หน่วย bpm | ใช้ดู body stress, fatigue, recovery, caffeine/alcohol response |
| `hrv` | number | Heart Rate Variability หน่วย ms | ใช้ดู recovery, stress load และ autonomic nervous system trend |
| `steps` | number | จำนวนก้าวต่อวัน | ใช้ดู physical inactivity, routine drop และ activity drift |
| `active_minutes` | number | จำนวนนาทีที่มีกิจกรรมทางกายระดับ active | ใช้ดู underactivity, activity balance หรือ recovery load |

หมายเหตุ:

- `resting_hr` สูงกว่าปกติของตัวเอง อาจแปลว่าร่างกายมี load สูงขึ้น แต่ไม่ใช่ diagnosis
- `hrv` ควรเทียบกับ baseline ของ user คนเดิม ไม่ควรเทียบข้ามคน
- LifeTwin ควรดู trend 3-day หรือ 7-day average มากกว่าดูค่าแค่วันเดียว

ตัวอย่าง drift:

```ts
baseline_sleep_duration = 7.1
current_3day_sleep_duration = 5.8
sleep_drift = -18%

baseline_hrv = 52
current_3day_hrv = 42
hrv_drift = -19%

baseline_resting_hr = 62
current_3day_resting_hr = 68
rhr_drift = +6 bpm
```

## 3. Daily Check-in / Lifestyle Context Fields

ข้อมูลที่ user กรอกเองวันละครั้ง เพื่อช่วยอธิบายว่า wearable drift อาจเกิดจาก lifestyle trigger อะไร

ข้อมูลกลุ่มนี้ไม่จำเป็นต้องวัดทุกนาที แนะนำให้เก็บวันละครั้ง เช่น ตอนเย็น ก่อนนอน หรือหลังเลิกงาน

| Field | Type | คืออะไร | ใช้ทำอะไร |
|---|---|---|---|
| `stress_level` | number 1-5 | ระดับความเครียดของวันนี้ | ใช้ดู stress drift และเชื่อมกับ sleep, HRV, RHR |
| `mood_level` | number 1-5 | mood โดยรวมของวันนี้ | ใช้ดู mood drift, fatigue และ wellbeing trend |
| `workload_level` | number 1-5 | ภาระงานหรือภาระเรียนของวันนี้ | ใช้อธิบาย stress, sleep drift และ activity drop |
| `caffeine_cups` | number | จำนวนแก้วคาเฟอีนที่ดื่มวันนี้ | ใช้ดู caffeine load และผลต่อ sleep/recovery |
| `caffeine_after_2pm` | boolean | วันนี้ดื่มคาเฟอีนหลังบ่ายสองหรือไม่ | ใช้เชื่อมกับ sleep timing, HRV drop และ RHR increase |
| `salt_level` | string | ระดับอาหารเค็มของวันนี้ เช่น low, normal, high | ใช้ดู sodium behavior และเชื่อมกับ BP/weight drift |
| `sugary_drink_count` | number | จำนวนเครื่องดื่มหวานวันนี้ | ใช้ดู sugar habit, metabolic risk และ weight trend |
| `screen_before_bed_minutes` | number | ใช้จอก่อนนอนกี่นาที | ใช้ดูผลต่อ sleep timing และ sleep quality |
| `walk_after_meal` | boolean | วันนี้เดินหลังอาหารหรือไม่ | ใช้ดู activity habit และเป็น micro-action ที่ทำได้ง่าย |
| `late_heavy_meal` | boolean | วันนี้กินมื้อหนักใกล้เวลานอนหรือไม่ | ใช้ดูผลต่อ sleep quality, RHR และ recovery |
| `note` | string | note สั้น ๆ จาก user | ใช้เก็บ context เพิ่มเติม เช่น deadline, sick, travel, family stress |

ตัวอย่าง check-in:

```json
{
  "stress_level": 4,
  "mood_level": 2,
  "workload_level": 5,
  "caffeine_cups": 2,
  "caffeine_after_2pm": true,
  "salt_level": "high",
  "sugary_drink_count": 1,
  "screen_before_bed_minutes": 90,
  "walk_after_meal": false,
  "late_heavy_meal": true,
  "note": "งานหนัก มี deadline และนอนดึก"
}
```

### Stress / Mood / Workload Scale

คะแนน 1-5 เป็น subjective self-report จึงไม่ควรเทียบข้ามคน แต่ควรใช้เทียบกับ baseline ของ user คนนั้น

#### `stress_level`

| Score | Meaning |
|---|---|
| 1 | สบายมาก แทบไม่มีความกดดัน |
| 2 | เครียดเล็กน้อย แต่จัดการได้ง่าย |
| 3 | เครียดปานกลาง ยังทำงานหรือเรียนได้ปกติ |
| 4 | เครียดมาก รบกวนสมาธิ |
| 5 | เครียดหนักมาก รู้สึก overwhelmed |

#### `mood_level`

| Score | Meaning |
|---|---|
| 1 | แย่มาก หมดแรงหรือใจตก |
| 2 | ค่อนข้างแย่ เหนื่อยหรือหงุดหงิด |
| 3 | กลาง ๆ เฉย ๆ |
| 4 | ค่อนข้างดี มีพลังพอสมควร |
| 5 | ดีมาก สดชื่น มีแรงจูงใจ |

#### `workload_level`

| Score | Meaning |
|---|---|
| 1 | งานหรือเรียนเบามาก |
| 2 | งานไม่หนัก จัดการได้สบาย |
| 3 | งานปกติ มี deadline บ้าง |
| 4 | งานหนัก มี deadline หรือ meeting เยอะ |
| 5 | งานล้นมาก แทบไม่มีเวลาพัก |

## 4. Voice Check-in Fields

ข้อมูลจาก voice check-in ใช้ลด friction ในการกรอกข้อมูล โดยให้ user พูดเล่าวันนี้ แล้ว AI แปลงเป็น structured fields

| Field | Type | คืออะไร | ใช้ทำอะไร |
|---|---|---|---|
| `voice_transcript` | string | ข้อความที่แปลงมาจากเสียงของ user | ใช้เป็น raw text ก่อน extract field |
| `extracted_fields` | object | fields ที่ AI ดึงออกมาจาก transcript | ใช้เติม daily check-in fields โดยให้ user confirm/edit ก่อน save |

ตัวอย่าง user พูด:

> วันนี้งานหนักมาก เครียด 4 กินกาแฟสองแก้ว แก้วนึงตอนบ่ายสาม กินข้าวเค็ม แล้วไม่ได้เดินหลังอาหาร

ตัวอย่าง `voice_transcript`:

```text
วันนี้งานหนักมาก เครียด 4 กินกาแฟสองแก้ว แก้วนึงตอนบ่ายสาม กินข้าวเค็ม แล้วไม่ได้เดินหลังอาหาร
```

ตัวอย่าง `extracted_fields`:

```json
{
  "stress_level": 4,
  "mood_level": null,
  "workload_level": 5,
  "caffeine_cups": 2,
  "caffeine_after_2pm": true,
  "salt_level": "high",
  "sugary_drink_count": null,
  "screen_before_bed_minutes": null,
  "walk_after_meal": false,
  "late_heavy_meal": null,
  "note": "งานหนัก เครียด กินกาแฟตอนบ่าย กินเค็ม ไม่ได้เดินหลังอาหาร"
}
```

หลักการสำคัญ:

- AI ควร extract เฉพาะสิ่งที่ user พูดหรือสื่อชัดเจน
- ถ้า user ไม่ได้พูดถึง field ไหน ให้เป็น `null`
- ต้องมีหน้า confirm/edit ก่อนบันทึก
- Voice ใช้เพื่อเติม field ไม่ใช่เพื่อวินิจฉัยสุขภาพ

## 5. Micro-action / Outcome Fields

ข้อมูลกลุ่มนี้ใช้ดูว่า micro-action ที่ LifeTwin แนะนำเหมาะกับ user ไหม ทำได้จริงไหม และส่งผลดีหรือไม่

| Field | Type | คืออะไร | ใช้ทำอะไร |
|---|---|---|---|
| `micro_action_response` | string | user ตอบต่อ action ที่ระบบแนะนำว่าอย่างไร | ใช้ดูว่า action นั้นทำได้จริงหรือเหมาะกับชีวิต user ไหม |
| `action_completed` | boolean | user ทำ action นั้นสำเร็จหรือไม่ | ใช้เชื่อม action กับ outcome วันถัดไป |
| `action_feedback` | string | feedback ของ user ต่อ action หลังลองทำ | ใช้เรียนรู้ว่า action ช่วยจริง ยากเกินไป หรือไม่เกี่ยวข้อง |
| `user_felt_better` | string | user รู้สึกดีขึ้นหลัง action หรือไม่ | ใช้เทียบ subjective outcome กับ wearable outcome |

ตัวอย่าง `micro_action_response`:

```ts
micro_action_response:
  | "i_can_do_this"
  | "too_hard"
  | "not_relevant"
  | "skip"
```

ตัวอย่าง `action_feedback`:

```ts
action_feedback:
  | "helpful"
  | "not_helpful"
  | "too_hard"
  | "not_relevant"
```

ตัวอย่าง `user_felt_better`:

```ts
user_felt_better:
  | "yes"
  | "no"
  | "unsure"
```

ตัวอย่าง outcome:

```json
{
  "micro_action_response": "i_can_do_this",
  "action_completed": true,
  "action_feedback": "helpful",
  "user_felt_better": "yes"
}
```

การใช้งานใน LifeTwin:

```text
Yesterday's action:
No caffeine after 2pm

Next-day result:
Sleep start time: 01:40 -> 00:55
Sleep duration: 5.8h -> 6.4h
HRV: 42 -> 47 ms
RHR: 68 -> 65 bpm
Mood: 2/5 -> 3/5

LifeTwin learned:
This action may help this user's sleep recovery.
```

## 6. Complete MVP Field List

```ts
{
  birth_date,
  gender,
  height,
  weight,
  target_group,
  main_concern,
  has_wearable,

  sleep_duration,
  sleep_start_time,
  resting_hr,
  hrv,
  steps,
  active_minutes,

  stress_level,
  mood_level,
  workload_level,
  caffeine_cups,
  caffeine_after_2pm,
  salt_level,
  sugary_drink_count,
  screen_before_bed_minutes,
  walk_after_meal,
  late_heavy_meal,
  note,

  voice_transcript,
  extracted_fields,

  micro_action_response,
  action_completed,
  action_feedback,
  user_felt_better
}
```

## 7. How These Inputs Support the LifeTwin Loop

| Loop Step | Fields Used | Purpose |
|---|---|---|
| Build profile | `birth_date`, `gender`, `height`, `weight`, `target_group`, `main_concern` | เข้าใจ context พื้นฐานของ user |
| Build baseline | `sleep_duration`, `sleep_start_time`, `resting_hr`, `hrv`, `steps`, `active_minutes` | สร้างค่าปกติส่วนตัว |
| Detect drift | wearable fields + rolling average | ดูว่าร่างกายเริ่มเบี่ยงจาก baseline หรือไม่ |
| Add context | daily check-in fields | เข้าใจ trigger ที่อาจทำให้เกิด drift |
| Voice input | `voice_transcript`, `extracted_fields` | ลดภาระการกรอกฟอร์ม |
| Recommend action | drift + trigger + `main_concern` | เลือก micro-action ที่เหมาะกับ user |
| Track outcome | `action_completed`, `action_feedback`, `user_felt_better` | ดูว่า action ได้ผลจริงไหม |
| Learn | action history + next-day wearable trend | เรียนรู้ว่า action ไหนช่วย user คนนั้น |

## 8. One-line Summary

LifeTwin ใช้ข้อมูล profile, wearable signals, daily context, voice check-in และ outcome feedback เพื่อสร้าง personal baseline, ตรวจจับ lifestyle drift, หา trigger, แนะนำ micro-action และเรียนรู้ว่าอะไรช่วย user คนนั้นจริง โดยไม่ทำหน้าที่เป็น medical diagnosis
