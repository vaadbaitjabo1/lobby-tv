# Lobby TV — מצב הפרויקט

**עודכן: 31.12.2026.** זה מקור האמת לפרויקט. (`lobby-tv.txt` ישן.)
בתחילת שיחה חדשה: לקרוא קובץ זה, ואת `NOTES.local.md` אם קיים (לא עולה ל-GitHub).

## מה זה
מסך לובי לבניין ז׳בוטינסקי 1, אזור. מוצג על טלוויזיות (סמסונג, TCL, Haier) וסטרימרים.

| | |
|---|---|
| אתר לטלוויזיה (בלי סמן עכבר) | https://vaadbaitjabo1.github.io/lobby-tv/#/tv |
| אתר רגיל | https://vaadbaitjabo1.github.io/lobby-tv/ |
| ניהול | https://vaadbaitjabo1.github.io/lobby-tv/#/admin |
| בדיקת מצב שבת | https://vaadbaitjabo1.github.io/lobby-tv/#/tv?sim=shabbat |
| ריפו (ציבורי — בלי סודות!) | https://github.com/vaadbaitjabo1/lobby-tv |
| אתר מקור ישן (AppDeploy) | https://e52860b99a4f4b8c84.v2.appdeploy.ai/ |

## Stack
React 18 + Vite 6, inline styles בלבד, HashRouter, Supabase, GitHub Pages.

## מבנה המסך (`src/App.jsx`, RTL)
- **כותרת:** "ז׳בוטינסקי 1, אזור" (ימין), דגל גדול מתנופף (מרכז), שעה/תאריך עברי ולועזי + מזג אוויר (שמאל).
- **עמודה ימנית:** גלריה (תמונות וסרטוני YouTube).
- **עמודה אמצעית:** הודעות לדיירים + כרטיס מתחלף (ספורט / כלכלה / נולדו היום).
- **עמודה שמאלית:** עסקים של דיירים (בשבת: לוח שבת) + QR לחברת הניהול.
- **תחתית:** שני כרטיסים בהירים — חדשות (ימין) ושווקים (שמאל).

## התנהגות שהמשתמש ביקש — לא לשנות בלי לבקש
- **חדשות:** כותרת נדחפת למעלה כל 4 שנ׳. פורמט `HH:MM : כותרת`, **שעת הפרסום במקור** (לא שעת המשיכה, בלי המילה "עודכן").
- **שווקים:** כל מדד לבד 5 שנ׳, **בלי שעה**; דולר/יורו/ליש"ט יחד. מדדים: ת"א 35, ת"א 125, S&P 500, נאסד"ק, דאו, דאקס.
- **עיצוב הטיקר:** התוויות ("חדשות", "שווקים") בצד ימין של כל כרטיס, רווח ביניהם, רקע תכלת בהיר (לא כחול כהה).
- **סרטונים:** כל סרטון עד סופו ואז הבא; מתנגן ישירות מקישור YouTube שמוזן בניהול.
- **תמונות במבזקים:** תמונה שלמה וחדה מעל הטקסט (לא חתוכה).
- **כותרות:** גדולות, קריאות מרחוק בטלוויזיה.
- **כרטיס עסקים:** שם וטלפון בולטים אבל מאוזנים (המשתמש: "הגזמת" על גופן שממלא את כל השטח), טקסט ממורכז, טלפון במסגרת תכלת, מרווח אוורירי בין שם, תיאור וטלפון (השם מעט גבוה יותר).
- **דגל:** גדול, במרכז הכותרת, מתנופף.
- **"ברוכים הבאים" וטקסט חברת הניהול (QR):** הוגדלו במידה מתונה. "ברוכים הבאים" בגופן קליל Varela Round (2.1rem), שם הבניין 4rem, טקסט ה-QR 1.4rem.
- **שבת:** אוטומטי משישי 07:00 עד שבת 21:00.
- **נולדו היום:** הלוגיקה של האתר הישן (AppDeploy) — המשתמש אוהב אותה.

## מקורות מידע
| מה | ראשי | גיבוי |
|---|---|---|
| חדשות | `lobby-feed` (ynet RSS 2) | rss2json → allorigins (rss2json עלול להיות ישן בשעות) |
| מדדים ומט"ח | `lobby-feed` (Yahoo Finance) | AppDeploy `/api/market-data` → open.er-api |
| ספורט / כלכלה | `lobby-feed` (ynet RSS 3 / 6) | rss2json |
| נולדו היום | `lobby-feed` → AppDeploy `/api/born-today` | ויקיפדיה העברית (בתוך הפונקציה) |
| פרשה וזמנים | HebCal + ויקיפדיה (ישירות) | טבלת תקצירים ב-`ShabbatPanel.jsx` |
| מזג אוויר | OpenWeather (ישירות) | — |
| תוכן הניהול | Supabase: `settings`, `gallery`, `announcements`, `businesses` (realtime + כל 30 שנ׳) | — |

רענון: חדשות ומבזקים כל 30 דק׳, מדדים כל 5 דק׳, מזג אוויר כל 10 דק׳.

## Supabase Edge Function `lobby-feed`
- קוד: `supabase/functions/lobby-feed/index.ts`. פרויקט Supabase בשם `lobby-tv`.
- **push ל-GitHub לא מעדכן את הפונקציה.** אחרי שינוי: להעתיק את הקובץ → Supabase Dashboard → Edge Functions → `lobby-feed` → להדביק (Ctrl+A, Ctrl+V) → Deploy.
- העתקה ללוח:
  ```powershell
  Get-Content -Raw -Encoding utf8 "C:\Alon\Claude\lobby-tv\supabase\functions\lobby-feed\index.ts" | Set-Clipboard
  ```
- בדיקה מקומית: Node 24 יכול להריץ את הקובץ אם מגדירים `globalThis.Deno = { serve }` לפני ה-import.
- **מצב פריסה:** הגרסה המלאה (חדשות, מדדים, ספורט, כלכלה, נולדו היום) פרוסה ונבדקה ב-23.12.2026.

## קבצים מרכזיים
| קובץ | תפקיד |
|---|---|
| `src/components/NewsTicker.jsx` | טיקר. זמנים: `NEWS_MS`, `MARKET_MS` |
| `src/hooks/useNewsTicker.js` | חדשות + שווקים, עיצוב שקופיות |
| `src/lib/feed.js` | קריאה משותפת ל-`lobby-feed` |
| `src/components/FeaturedCard.jsx`, `src/hooks/useFeaturedContent.js` | כרטיס מתחלף (ספורט › כלכלה › נולדו) |
| `src/components/Gallery.jsx` | גלריה; `YouTubeSlide` מזהה סוף סרטון (postMessage). תמונה 7 שנ׳ |
| `src/components/ShabbatPanel.jsx`, `src/hooks/useShabbat.js` | שבת |
| `src/components/BusinessPromo.jsx`, `QRBox.jsx`, `Announcements.jsx` | עסקים (`FittedText`, תקרה `MAX_TEXT_PX`), QR, הודעות |
| `src/components/WavingFlag.jsx` | דגל SVG שמצויר מחדש ~30 פעמים בשנייה (תנופה בפרוסות CSS יצאה עם פסים במסך קטן) |
| `src/admin/` | ניהול (Supabase Auth: אימייל + סיסמה של משתמש קיים) |
| `src/polyfills.js`, `vite.config.js` | תמיכה בדפדפני טלוויזיה ישנים |

לא בשימוש: `Birthdays`, `QRStrip`, `RotatingContent`, `RotatingPanel`, `ShabbatWidget`, `WelcomeBanner`, `YoutubePlayer`.

## טלוויזיות — מגבלות חשובות
- דפדפן סמסונג הציג **מסך לבן** עד שהבנייה הותאמה: `target: chrome56`, סקריפט רגיל (לא module), polyfills.
- **לא להשתמש** ב-CSS `inset` / `aspect-ratio`. flex `gap` לא עובד בדפדפנים ישנים (רק מצטופף).
- סטרימרים / Google TV: מומלץ TV Bro או Fully Kiosk. ל-Apple TV אין דפדפן.
- חשוב לכבות בטלוויזיה שומר מסך / כיבוי אוטומטי.
- **קנה מידה** (`src/components/ScreenStage.jsx`): המסך מעוצב ל-1920×1080 ומוקטן/מוגדל כיחידה אחת לגודל שהדפדפן מדווח.
  Haier בלובי דיווח כ-960×540 והכול יצא ענק וחתוך. בתוך התצוגה **לא להשתמש ב-vh/vw** (הם לא עוברים קנה מידה).
- `viewport width=device-width` ב-`index.html`.
- **אין רענון אוטומטי לגרסה חדשה:** אחרי פריסה צריך לרענן את הדף בטלוויזיה (או לסגור ולפתוח). תוכן מהניהול כן מתעדכן לבד.
- תנופת הדגל עוד לא נבדקה על טלוויזיה אמיתית.
- נבדק בסמסונג ביתי של המשתמש — עובד. Haier בלובי: תמונה מ-30.12 מראה מסך מלא ותקין עם הדגל.

## פריסה ופיתוח
- `git push origin main` → GitHub Actions בונה ומפרסם (כ-2 דק׳). כשל בשלב Deploy יכול להיות זמני — commit ריק ו-push שוב.
- פיתוח: `.claude/launch.json` — `lobby-tv` (dev, 5173), `lobby-tv-dist` (הגרסה הבנויה, 4173).
- בדיקת רזולוציה: 1920×1080 וגם 960×540.
- Keepalive: `.github/workflows/supabase-keepalive.yml` — כל יום, שאילתה אמיתית לטבלת `settings`.
  GitHub מכבה workflows מתוזמנים אחרי 60 יום בלי commits (המשתמש בחר להשאיר כך).
- אם התוכן מהניהול נעלם: לבדוק אם פרויקט Supabase ב-Pause → Resume (ה-DNS חוזר אחרי כמה דקות).

## טיוטה: פריסה חדשה (לא באתר החי)
המשתמש בחר פריסה "ב": וידאו ומבזקים למעלה; הודעות ועד, עסקים ו-QR למטה; "נולדו היום" אופקי.
**לא להעלות לאתר עד אישור.** שמורה מקומית ב-`git stash` (החדש ביותר שמתחיל ב-"sim B:").
צפייה: `git stash pop` → `npx vite build` → `#/?layout=b`. בהטמעה: לטפל במצב בלי הודעות ובמצב שבת.

## פתוח
- [ ] רענון אוטומטי של הטלוויזיות כשעולה גרסה חדשה.
- [ ] פרסומות YouTube מופיעות באזור הסרטון.
- [ ] בדיקה בטלוויזיות הלובי: צליל, חיתוכים, כיבוי אוטומטי, חזרה אחרי הפסקת חשמל.
- [ ] העלאת MP4 בניהול אפשרית אבל המסך לא מציג וידאו שאינו YouTube.
- [ ] שדה "YouTube playlist" בהגדרות הניהול לא משפיע על המסך.
- [ ] ניהול בטלפון — לבדוק שהרוחב 1920 לא מקטין אותו מדי.
- [ ] לשקול זמן מקסימלי לסרטון (סרטון ארוך מעכב את הבאים).
- [ ] QR של חברת הניהול — מוגדר בניהול; ברירת המחדל בקוד היא מספר דמה.
