# הערכת עלות AI לבקשת טקסט חופשי (מחקר בלבד)

**תאריך בדיקה:** 6 בנובמבר 2026 (Asia/Jerusalem)  
**סטטוס:** מחקר בלבד — אין יישום, אין הרשמה, אין מפתחות API.  
**הקשר:** אתר סטטי למאמני כדורגל עם רישיון UEFA; parser מקומי he/en בעלות אפס. Oran ביקש הערכת עלות להוספת AI.

## שני שימושים אפשריים

| # | שימוש | טוקנים להערכה (כולל system prompt / schema) |
|---|--------|-----------------------------------------------|
| (1) | חילוץ שדות ל-JSON (גיל, שחקנים, משך, PTP/11v11, game moment, principle, ציוד, מגרש) | ~400 input / ~150 output |
| (2) | ניסוח טקסט אימון (coaching points, תיאורים) he/en | ~1,500 input / ~1,200 output |

**הנחות:** 10 בקשות למאמן לחודש; עברית מתוקנת גרוע מאנגלית (~+25% טוקנים — מצוין בטבלאות כהערת רגישות); אין caching; מחיר Standard (לא Batch); חשיבה/thinking tokens ב-Gemini נספרים כפלט לפי דפי התמחור.

## ארבע אופציות (מחירים רשמיים)

| אפשרות | מודל | Input / 1M | Output / 1M | Free tier | מקור |
|--------|------|------------|-------------|-----------|------|
| A | Google **Gemini 2.5 Flash-Lite** | $0.10 | $0.40 | כן (טוקנים בחינם; מגבלות RPM/RPD לפי פרויקט ב-AI Studio) | [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) |
| B | Google **Gemini 3.5 Flash-Lite** | $0.30 | $2.50 | כן | אותו מקור |
| C | OpenAI **gpt-5-nano** (עדיין במחירון; מסומן Deprecated — לעומסים חדשים ממליצים על **gpt-6-luna** $0.10/$0.50) | $0.05 | $0.40 | אין free tier ייצור אמיתי (רק ניסיון/חשבון בתשלום) | [OpenAI pricing](https://developers.openai.com/api/docs/pricing) |
| D | Anthropic **Claude Haiku 5.5** (prompts ≤100K) | $0.10 | $0.50 | אין free tier קבוע; קרדיטים התחלתיים קטנים לחדשים | [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing) |

**הערות Gemini:** ב-Free — "Used to improve our products" = **Yes**; ב-Paid = **No** ([תנאים](https://ai.google.dev/gemini-api/docs/pricing)). מגבלות RPD/RPM ל-Free משתנות לפי מודל ופרויקט; הדף הרשמי מפנה ל-[AI Studio Rate Limit](https://aistudio.google.com/rate-limit) ולא מפרסם מספרים קבועים לכל מודל — לכן לא לנחש RPD. מקורות משניים מדווחים על סדרי גודל נמוכים ל-Free (עשרות–מאות RPD) ולכן **Free מתאים רק לפרוטוטיפ פנימי**, לא לייצור עם אלפי מאמנים.

**Gemini 3.6 Flash** (לשם השוואה, לא מומלץ כאן): $0.75/$3.75 עד 31.12.2026 ואז $1.50/$7.50 — יקר מדי לחילוץ שדות.

## עלות לבקשה ולחודש

נוסחה: `(in/1e6)×Pin + (out/1e6)×Pout`.

### עלות לבקשה אחת (USD)

| מודל | (1) חילוץ | (2) ניסוח | (1)+(2) |
|------|-----------|-----------|---------|
| A Gemini 2.5 Flash-Lite | $0.000100 | $0.000630 | $0.000730 |
| B Gemini 3.5 Flash-Lite | $0.000495 | $0.003450 | $0.003945 |
| C gpt-5-nano | $0.000080 | $0.000555 | $0.000635 |
| C′ gpt-6-luna | $0.000115 | $0.000750 | $0.000865 |
| D Haiku 5.5 | $0.000115 | $0.000750 | $0.000865 |

### עלות חודשית — רק (1) חילוץ · 10 בקשות/מאמן

| מודל | 100 מאמנים (1K req) | 1,000 (10K) | 10,000 (100K) |
|------|---------------------|-------------|---------------|
| A 2.5 Flash-Lite | **$0.10** | **$1.00** | **$10** |
| B 3.5 Flash-Lite | $0.50 | $4.95 | $49.50 |
| C gpt-5-nano | **$0.08** | **$0.80** | **$8** |
| C′ / D luna / Haiku | $0.12 | $1.15 | $11.50 |

### עלות חודשית — (1)+(2) · אותן הנחות

| מודל | 100 | 1,000 | 10,000 |
|------|-----|-------|--------|
| A 2.5 Flash-Lite | **$0.73** | **$7.30** | **$73** |
| B 3.5 Flash-Lite | $3.95 | $39.45 | $395 |
| C gpt-5-nano | **$0.64** | **$6.35** | **$64** |
| C′ / D | $0.87 | $8.65 | $87 |

רגישות עברית (+25% טוקנים ב-(1)): ב-10K מאמנים עלות A עולה מ-$10 ל-~$12; C מ-$8 ל-~$10 — עדיין זניח.

אם LLM רק ב-fallback לביטחון נמוך של ה-parser המקומי (הנחה: ~15% מהבקשות): חלק את מספרי (1) ב-~6.5 → ב-10K מאמנים עם A: **~$1.5/חודש** לטוקנים בלבד.

## Backend לשמירת ה-API key

אסור לקרוא ל-LLM מהדפדפן עם מפתח חשוף. נדרש proxy serverless:

| ספק | Free | מספיק לנפחים שלנו? | מקור |
|-----|------|---------------------|------|
| **Cloudflare Workers** | 100,000 בקשות/יום; 10ms CPU; $0 | כן: 10K מאמנים × 10 = ~3.3K/יום ≪ 100K | [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) |
| **Vercel Functions (Hobby)** | 1M invocations/חודש; שימוש אישי/לא-מסחרי | טכנית כן; **Hobby אסור למוצר מסחרי** | [Vercel Hobby](https://vercel.com/docs/plans/hobby) / [Functions pricing](https://vercel.com/docs/functions/usage-and-pricing) |
| **Netlify Functions** | מגבלת קרדיטים חודשית (Free) | צר יותר; עלול להיעצר | [Netlify pricing](https://www.netlify.com/pricing/) |

**המלצת proxy:** Cloudflare Workers Free (+ KV ל-rate limit לפי IP/משתמש). עלות backend צפויה **$0** עד ~3M בקשות/חודש; מעבר ל-Free: Workers Paid $5/חודש + $0.30/מיליון בקשות.

**הגנת ניצול:** מפתח רק ב-Worker; rate limit לפי session/IP; cap יומי לפרויקט; אין קריאה בלי trial/הרשמה אחרי הניסיון; אופציונלי: חתימת בקשה קצרה מהלקוח.

## Latency · איכות עברית · פרטיות

- **Latency (הערכה, לא benchmark):** חילוץ JSON במודלים קטנים ~0.3–1.0 שניות; ניסוח אימון ~1–3 שניות; +~50–150ms ל-Worker. מקורות ספקים מציינים Flash/Flash-Lite / Haiku כמיועדים ל-latency נמוך, בלי SLA פומבי ל-TTFT.
- **עברית (הערכה איכותית):** Gemini ו-OpenAI ו-Claude כולם מטפלים בעברית סבירה לחילוץ שדות מובנה; לניסוח coaching points מקצועי בעברית כדאי בדיקת A/B קצרה מול מאמן UEFA — אין כאן benchmark מצוטט.
- **פרטיות:** טקסט המאמן נשלח לספק בחו״ל. OpenAI API — כברירת מחדל לא מאמן על קלטי API ([Your data](https://developers.openai.com/api/docs/guides/your-data)). Anthropic API — לא מאמן כברירת מחדל; שמירה סטנדרטית ~30 יום ([API retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)). Gemini Free — תוכן **כן** לשיפור מוצרים; Paid — **לא**. בישראל: חוק הגנת הפרטיות התשמ״א-1981 + תיקוני אבטחה — יש ליידע מאמנים בהעברה לחו״ל, מטרה, וזכויות; להימנע משליחת PII מיותר; עדיף Paid + מדיניות שמירה מינימלית.

## המלצה

1. **להשאיר את ה-parser המקומי כברירת מחדל** (חינם, offline, מיידי) — תואם החלטת Oran על אפס עלויות כרגע.
2. **אם בכלל מוסיפים AI:** רק **fallback** כשביטחון ה-parser נמוך, ורק לשימוש **(1) חילוץ שדות** תחילה; שימוש (2) ניסוח — שלב מאוחר אופציונלי.
3. **מודל מומלץ לכסף/ביצועים:** **Gemini 2.5 Flash-Lite במסלול Paid** (או **gpt-5-nano** אם מעדיפים OpenAI; לייצור חדש לשקול **gpt-6-luna** כי nano מסומן Deprecated). עלות צפויה עם fallback ~15%: סדר גודל **$0–$2/חודש** ב-1K מאמנים ו-**~$1–$12/חודש** ב-10K מאמנים לטוקנים + **$0** ל-Cloudflare Workers Free.
4. **לא להסתמך על Gemini Free לייצור** (מגבלות + שימוש בתוכן לאימון מוצרים של Google).
5. **יישום דורש אישור מפורש של Oran** לעלות, לפתיחת חשבון ספק, ולמפתח API — לפי המדיניות הנוכחית (אפס עלויות / לשאול לפני כל הוצאה).

## מקורות (נבדקו 2026-11-06)

- https://ai.google.dev/gemini-api/docs/pricing  
- https://ai.google.dev/gemini-api/docs/rate-limits  
- https://developers.openai.com/api/docs/pricing  
- https://platform.claude.com/docs/en/about-claude/pricing  
- https://developers.cloudflare.com/workers/platform/pricing/  
- https://vercel.com/docs/plans/hobby · https://vercel.com/docs/functions/usage-and-pricing  
- https://www.netlify.com/pricing/  
- https://developers.openai.com/api/docs/guides/your-data  
- https://platform.claude.com/docs/en/manage-claude/api-and-data-retention  
