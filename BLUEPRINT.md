# Перчик Кликер — CSS-токены и раскладка

Анти-slop blueprint подарка Матвею. Не лендинг, не дашборд и не клон «Саян Кликера». Факты только из `assets/media_manifest.json`, `assets/photos/`, `assets/secrets/`, `js/profiles.js`.

## 0. Отличие от Sayan Clicker

| Sayan Clicker (`sayan-clicker/docs/index.html`) | Перчик Кликер |
|---|---|
| Тёмное стекло: `backdrop-filter: blur(6–14px)`, amber/rose градиенты | Тёплая бумага, жёсткие кромки, реальные фото кота |
| Qt/Python UI, ровные панели и перекрытия | Одна страница, тактильная лапа и голос Перчика |
| Одинаковые карточки | Разная геометрия Bento, один главный жест — клик |

## 1. Запрещено

- Фиолетово-бирюзовые blur-пятна, `backdrop-filter`, `linear-gradient`, neon-glow.
- Три одинаковые карточки «ракета/щит/молния», ровные сетки по 3 колонки.
- Стоковые или сгенерированные коты — только кадры из `assets/photos/`.
- «Next-Gen / Revolutionize / Раскройте потенциал» — текст только из `t`/`s` манифеста.
- Canvas-конфетти, курсорные хвосты, scroll-jacking, автозвук, скелетоны.
- Две равноправные CTA: главное действие — лапа, «грустная мина» вторична.
- Emoji как иконки интерфейса; допустимы только подписи из игры: 🥺, 🎂, 🔴.

## 2. Цвета — Tabby & Chili Pepper

```css
:root {
  color-scheme: light;
  /* бумага и чернила */
  --bg:#F5F0E6; --sheet:#FFFCF6; --ink:#231F1A; --ink-2:#625A4F;
  /* рыжий полосатый */
  --tabby:#B75F33; --tabby-ink:#8A4321; --cream:#E8DCC3; --stripe:#3A322A;
  /* перец чили */
  --chili:#C4362B; --chili-ink:#9B2A22;
  /* состояния */
  --sleep:#6F8497; --focus:#2C5D95;
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg:#17120F; --sheet:#241C17; --ink:#F6EEE2; --ink-2:#C4B6A6;
  --tabby:#E08A4F; --tabby-ink:#F0B285; --cream:#3A2D23; --stripe:#0F0B09;
  --chili:#F0604F; --chili-ink:#FF9B8E;
  --sleep:#9DB2C4; --focus:#8FC0F0;
}
/* theme:"auto" из profiles.js → тот же тёмный блок внутри
   @media (prefers-color-scheme:dark){ :root:not([data-theme="light"]){…} } */
```

`--tabby` — только крупные заливки, мелкий текст рыжим не делаем (`--tabby-ink`). `--chili` — только красная точка, активная вкладка, подпись грустной мины; никогда не фон страницы. Контраст проверяем измерением, а не на глаз.

## 3. Типографика и метрики

```css
:root{
  --font-display:'Bricolage Grotesque','Manrope',system-ui;
  --font-body:'Manrope',system-ui;
  --font-num:'JetBrains Mono',monospace;
  --fs-display:clamp(2.25rem,9vw,3.5rem); /* letter-spacing:-.03em */
  --fs-h2:clamp(1.375rem,5vw,1.875rem);
  --fs-body:1rem; --fs-cap:.8125rem; --fs-num:clamp(2rem,12vw,3rem);
  --s1:4px;--s2:8px;--s3:12px;--s4:16px;--s6:24px;--s8:32px;--s12:48px;
  --r-sheet:14px;--r-chip:999px;--r-paw:50%;
  --line:1px solid rgba(35,31,26,.14);
  --sh-sheet:0 1px 2px rgba(35,31,26,.06),0 10px 28px rgba(35,31,26,.05);
  --sh-paw:0 6px 0 var(--stripe),0 12px 20px rgba(35,31,26,.16);
  --sh-press:inset 0 2px 5px rgba(35,31,26,.18);
  --t-fast:120ms;--t-mid:220ms;--t-slow:420ms;
  --ease:cubic-bezier(.2,.7,.2,1);--spring:cubic-bezier(.34,1.56,.64,1);
}
```

Кириллический поднабор display-шрифта обязателен; нет — тихо падаем на `Manrope`. Движение только `transform`/`opacity`; `prefers-reduced-motion` обнуляет длительности.

## 4. Раскладка

**Desktop ≥900px**, `--wrap:1080px`:

```css
.bento{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(296px,.85fr);gap:var(--s8)}
.stage{grid-column:1;grid-row:1/span 3;aspect-ratio:4/5}
.rail {grid-column:2;grid-row:1/span 3;display:grid;grid-template-rows:auto minmax(0,1fr) auto}
```

Слева: заголовок → кадр → пузырь → счёт → лента разблокировок. Справа: мини-счётчики → 4 вкладки → записка. Bento неравный: один крупный кадр, узкая правая колонка; лента тайлов `span 3 / span 2 / span 1`, один тайл `grid-row: span 2`.

**Mobile 360px** — одна колонка, `padding-inline:16px`, `gap:16px`. Порядок: кадр → пузырь → счёт → лапа + грустная мина (sticky dock) → вкладки → панель → лента → 9 секретов.

```css
html,body{max-width:100%;overflow-x:clip}
*,*::before,*::after{min-width:0;box-sizing:border-box}
.stage{width:100%;aspect-ratio:4/5;overflow:hidden}
img,video{display:block;max-width:100%;height:auto}
.bubble{max-width:100%;overflow-wrap:anywhere}
.tabs{display:flex;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none}
.tabs::-webkit-scrollbar{display:none}
.dock{position:sticky;bottom:0;padding-bottom:calc(var(--s4) + env(safe-area-inset-bottom))}
.paw{width:min(148px,38vw);aspect-ratio:1}
```

Инвариант: `document.documentElement.scrollWidth === clientWidth` на 360/393/1440. Никаких `min-width` в px и `width:100vw` внутри колонок.

## 5. Компоненты

**Говорящий пузырь.** Один `<p aria-live="polite">`, фраза из `t`/`s` манифеста, `max-width:32ch`, фон `--cream`, хвост — повёрнутый квадрат 12px без тени. Не карусель, не typewriter.

**Кнопка «🥺 Грустная мина».** Настоящий `<button>` рядом с лапой. Нажатие → `stage[data-mood="beg"]`, кадр `perchik_sad.jpg`, реплика из манифеста и бонус. Фон `--sheet`, текст `--chili-ink`, кромка `0 4px 0 var(--stripe)`; `:active` → `translateY(3px)` + `0 1px 0`. Кулдаун через `disabled` + `aria-busy`, без спиннера.

**Мини-игра «🔴 Поймай точку».** Точка 14px `--chili` внутри `.stage`: `position:absolute`, `translate3d()`, зона касания ≥44px через псевдо-элемент. Без свечения и затемняющего оверлея. Серия ×1..×10 — в `--font-num` рядом со счётом.

**4 вкладки справа.** `Помощники / Апгрейды / Ачивки / 9 Жизней`: `role="tablist"` + `aria-selected`, навигация стрелками, один `role="tabpanel"`. Активная — подчёркивание 2px `--chili`, не светящаяся «пилюля». Содержимое — строки `grid-template-columns:auto 1fr auto` (уровень / название / цена), не три равные карточки.

**Birthday Welcome / Auth.** Нативный `<dialog>`; `::backdrop{background:rgba(35,31,26,.55)}` без blur. Поля: имя ≤32, аватар из 12 существующих, необязательный 4-значный ПИН. Имя Матвея (`/^(матвей|матюша|матвейка|matvey|motya|мотя)(\b|$)/i`) → бейдж «Именинник» и персональное приветствие. ПИН — только локальный FNV-хэш с солью `perchik_salt:` в `localStorage`, никогда не в разметке; честный текст: «Это подарок, не банк. ПИН — чтобы не стереть прогресс». Код `PERCHIK1.*` показываем только в профиле.

**15-секундный мини-гайд.** 3 шага × 5с, скип всегда доступен, плашка над dock: «Жми лапу → Грустная мина просит бонус → Лови точку и открой вкладки». Прогресс — 2px линия `transform:scaleX()`, три квадрата-индикатора, флаг `guideSeen` в профиле. При `prefers-reduced-motion` анимация выключена, текст остаётся.

## 6. Проверки перед сдачей

- `sitecheck perchik-present-clicker`.
- `scrollWidth === clientWidth` на 360/393/1440; клик → счёт → порог → кадр → звук.
- Контраст `--ink-2` и `--tabby-ink` по `--bg`/`--sheet` ≥ 4.5:1.
- Табы с клавиатуры, фокус в `<dialog>`, `aria-live`, `prefers-reduced-motion`.
