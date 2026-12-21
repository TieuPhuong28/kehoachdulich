---
version: alpha
name: Dotted Detour
description: "A friendly travel-scrapbook iOS style: pale dot-grid paper canvas, one dusty lagoon blue carrying every headline and action in SF Rounded, white polaroid cards pinned a few degrees off-axis with handwritten captions, round white icon stickers scattered like confetti, and brick-red dotted routes threading between them. A soft highlighter swipe sits under the one phrase that matters."
colors:
  primary: "#4A86A8"
  accent: "#C5584F"
  light:
    canvas: "#F5F6F2"
    dot: "#D9DFDD"
    surface: "#FFFFFF"
    lagoon: "#4A86A8"
    lagoon-deep: "#2E5F7E"
    lagoon-soft: "#DDEBF2"
    highlighter: "#C9E0EC"
    brick: "#C5584F"
    brick-soft: "#F6DFDB"
    mint: "#5FAE9B"
    mint-soft: "#D8EEE7"
    butter: "#E2A93B"
    butter-soft: "#FAEBC4"
    ink: "#21404F"
    secondary: "#6F8794"
    tertiary: "#A4B5BD"
    hairline: "#E4E9E8"
    map-land: "#EEF2EA"
    map-park: "#D3E8CB"
    map-water: "#BBDAEA"
    map-avenue: "#FBEDC6"
  dark:
    canvas: "#14212A"
    dot: "#22333E"
    surface: "#1D2E39"
    lagoon: "#7FB6D4"
    lagoon-deep: "#CFE6F2"
    lagoon-soft: "#243B49"
    highlighter: "#2C4C5F"
    brick: "#E3857C"
    brick-soft: "#43292A"
    mint: "#7CC9B6"
    mint-soft: "#203D38"
    butter: "#EFC265"
    butter-soft: "#40361C"
    ink: "#EAF2F5"
    secondary: "#9DB3BF"
    tertiary: "#647C89"
    hairline: "#2A3D49"
typography:
  wordmark: { fontFamily: SF Pro Rounded, fontSize: 34px, fontWeight: 800, lineHeight: 1.0 }
  display: { fontFamily: SF Pro Rounded, fontSize: 31px, fontWeight: 700, lineHeight: 1.12 }
  figure: { fontFamily: SF Pro Rounded, fontSize: 54px, fontWeight: 800, lineHeight: 1.0 }
  title: { fontFamily: SF Pro Rounded, fontSize: 26px, fontWeight: 700, lineHeight: 1.15 }
  row-title: { fontFamily: SF Pro Rounded, fontSize: 16.5px, fontWeight: 700, lineHeight: 1.2 }
  button: { fontFamily: SF Pro Rounded, fontSize: 18px, fontWeight: 700, lineHeight: 1.0 }
  body: { fontFamily: SF Pro Rounded, fontSize: 15px, fontWeight: 500, lineHeight: 1.35 }
  meta: { fontFamily: SF Pro Rounded, fontSize: 13.5px, fontWeight: 500, lineHeight: 1.25 }
  chip: { fontFamily: SF Pro Rounded, fontSize: 13.5px, fontWeight: 600, lineHeight: 1.0 }
  tag: { fontFamily: SF Pro Rounded, fontSize: 12.5px, fontWeight: 700, lineHeight: 1.0 }
  caption-hand: { fontFamily: Noteworthy, fontSize: 15px, fontWeight: 700, lineHeight: 1.1 }
rounded:
  photo: 14px
  polaroid: 20px
  card: 24px
  hero-card: 28px
  map: 26px
  sticker: 9999px
  pill: 9999px
spacing:
  margin: 20px
  card-padding: 18px
  card-gap: 14px
  row-gap: 10px
  polaroid-border: 9px
  dot-grid: 22px
  route-dot-gap: 9px
  cta-height: 60px
  tab-height: 62px
---

## Project overrides

App du lịch là PWA React (không phải SwiftUI) và đã có sẵn tính năng, nên các điểm sau thắng thẻ gốc:

- **Token** nằm ở `src/theme.css` (biến CSS, bản sáng và tối). `styles.css` chỉ dùng biến, không viết mã màu.
- **Chữ**: `ui-rounded` (SF Rounded trên iPhone/Mac), máy khác dùng chữ hệ thống. Bỏ chữ viết tay Noteworthy: font này thiếu dấu tiếng Việt. Dòng "viết tay" dùng chữ tròn màu `secondary`.
- **Chữ trên nền nhạt** thêm 3 màu đậm hơn để đủ độ tương phản: `brick-ink #A8423A`, `mint-ink #2F7A68`, `butter-ink #7A5A12` (bản tối dùng chính màu nhấn). Nút chính ở bản tối là nền lagoon sáng với chữ `#14212A`.
- **Bản đồ** vẫn là bản đồ thật (OpenStreetMap) vì đó là tính năng; chỉ khung bo 26pt, viền trắng 4pt và đường đi chấm tròn được làm theo thẻ.
- **Màu theo ngày** trên bản đồ (mỗi ngày một màu) vẫn giữ vì người dùng cần phân biệt ngày; bảng màu được đổi sang họ lagoon / brick / mint / butter.
- **Ảnh bìa chuyến** do người dùng chọn hoặc tải lên vẫn giữ, kể cả ảnh thật; bảng màu bìa đổi sang tông dịu hợp thẻ.
- **Biểu tượng emoji** trong danh mục, loại điểm và nội dung giữ nguyên ở đợt này (là dữ liệu và nhãn của sản phẩm), đặt trong "sticker" tròn trắng.
- **Form, bảng trượt, thanh tab 4 mục** là điều khiển của sản phẩm: giữ, mặc theo bề mặt, chữ và bo góc của thẻ. Không có thanh tab nổi dạng viên thuốc vì app điều hướng bằng trang và tab trong chuyến.
- **Mỗi màn một vệt highlighter** dưới tiêu đề trang.

# Design System: Dotted Detour (iOS)

All dimensions are iOS points (front matter writes `px`; 1px = 1pt). Reference device: iPhone 17 Pro, 402pt wide.

## 1. Visual Theme & Atmosphere

Dotted Detour looks like a travel journal laid open on a desk. The canvas is a cool off-white sheet of **dot-grid paper** (`#F5F6F2` with 2pt `#D9DFDD` dots every 22pt), and everything on it feels placed by hand: **white polaroid cards** tilted two to five degrees, **round white stickers** carrying a single coloured glyph, and **dotted routes** that wander across the page connecting them.

The palette is nearly monochrome. One dusty **lagoon blue** (`#4A86A8`) carries the wordmark, headlines, the primary pill and the map pins; a deeper tone (`#2E5F7E`) is used for the line that should land hardest. **Brick red** (`#C5584F`) is reserved for the route itself, the dotted line and its start dot, so the eye always knows where the path goes.

Type is SF Rounded throughout, bold and soft-cornered, with one exception: polaroid captions are **handwritten** (Noteworthy Bold) in slate grey, the way you would scribble under a photo. The emphasis device is a **highlighter swipe**, a pale blue bar sitting behind the lower half of one phrase per screen.

**Key Characteristics:**
- Dot-grid paper canvas `#F5F6F2`, dots `#D9DFDD` 2pt on a 22pt grid, full bleed
- Single brand blue `#4A86A8` for headline, CTA, pins; deep blue `#2E5F7E` for the punch line
- White polaroid cards, 20pt radius, 9pt border, rotated −5° to +4°, handwritten caption underneath
- Round white stickers (40–48pt) with one SF Symbol in lagoon, mint, butter or brick, slightly rotated
- Dotted routes: 3.2pt round dots, 9–10pt gap, brick red for the active path, 50% lagoon for the secondary
- Highlighter underline: `#C9E0EC`, 12–15pt tall, behind the bottom half of one phrase

## 2. Color Palette & Roles

### Brand & ink
- **Lagoon** `#4A86A8`: wordmark, first headline line, primary pill, default map pin, ring and bar fills, selected chip and tab.
- **Lagoon Deep** `#2E5F7E`: screen titles, highlighted phrase, figures, pill labels on white.
- **Ink** `#21404F`: row titles and quoted copy. Never pure black.
- **Secondary** `#6F8794`: metadata, handwritten captions. **Tertiary** `#A4B5BD`: inactive tab glyphs, separators, visited pins.

### Surfaces
- **Canvas** `#F5F6F2` with the dot grid; the only background.
- **Surface** `#FFFFFF`: polaroids, cards, stickers, floating pills, tab capsule. No borders; lift comes from shadow `lagoon-deep 10% / r14 / y6`.
- **Lagoon Soft** `#DDEBF2`: quote block, ring track, unvisited world dots.
- **Highlighter** `#C9E0EC`: the swipe only.

### Route & category accents
- **Brick** `#C5584F`: active dotted route, route start dot, "next stop" dashed outline, the peak bar in a chart, the Sip category.
- **Mint** `#5FAE9B` / `#D8EEE7`: Eat category, positive deltas.
- **Butter** `#E2A93B` / `#FAEBC4`: Vibe and photo-spot category, sun glyphs.


## 3. Typography & Hierarchy

| Role | Font | Size | Weight | Use |
|---|---|---|---|---|
| Wordmark | SF Rounded | 34pt | 800 | Lowercase, a brick pin replaces one letter |
| Display | SF Rounded | 31pt | 600 / 700 | Two-line cover headline; screen titles |
| Figure | SF Rounded | 54pt | 800 | Hero stat numeral in lagoon |
| Title | SF Rounded | 26pt | 700 | Place name on detail |
| Row Title | SF Rounded | 16.5pt | 700 | Stop rows, card heads |
| Button | SF Rounded | 18pt | 700 | Primary pill |
| Meta | SF Rounded | 13.5pt | 500–600 | Area, walk time, eyebrows |
| Caption (hand) | Noteworthy | 14–17pt | 700 | Under polaroids, one per card |


## 4. Component & Surface Craft

- **Polaroid card**: white, 20–22pt continuous radius, 9–11pt border on three sides, artwork clipped at 12–14pt, a 15–17pt handwritten caption with a small coloured glyph beneath. Rotate −5° to +4°; two neighbouring cards must lean opposite ways and overlap slightly.
- **Sticker**: white circle 40–48pt, one SF Symbol at 42% of the diameter, shadow `lagoon-deep 14% / r8 / y4`, rotated up to ±12°. Also serves as nav buttons (44pt, unrotated).
- **Dotted route**: `StrokeStyle(lineWidth: 3.2, lineCap: .round, dash: [0.1, 10])` on a smooth quad curve. It may run behind cards and off the screen edge. A 13pt solid brick dot marks the start.
- **Map card**: flat illustrated map (land, park, water, cream avenues, white streets), 26pt radius, 4pt white frame, floating white pills for the day label and a dark-blue pill for distance. District labels sit in open map area, never under a floating pill.
- **Primary pill**: full capsule, 60pt, lagoon, white 18pt bold label. Paired secondary is a 60pt white circle with a lagoon glyph. When docked over scrolling content, the bar sits on a paper fade (transparent to solid within the 30pt above the buttons) so no content shows between the two controls.

## 5. Layout, Spacing & Rhythm

- Screen margin 20pt (cover CTA 24pt); card padding 18pt; card gap 14pt; row gap 10pt.
- Inner screens: 13.5pt eyebrow + 31pt highlighted title, then cards; content inset 96pt at the bottom to clear the floating capsule.

## 6. Data, Media & Interactive States

- **Dot world map**: a 36×14 matrix of dots; default `#DDEBF2` at 52% of cell, walked dots lagoon at 78%, saved-not-yet dots brick at 66%.
- **Ring**: 11pt lagoon stroke on an 11pt lagoon-soft track, round cap, 25pt heavy percentage and an 11.5pt count inside.
- **Category bars**: 12pt capsule on a canvas-coloured track, filled in the category colour, count right-aligned in monospaced digits.

## 7. Do's & Don'ts

**Do**
- Keep the dot grid visible on every screen; cards float over it, they never replace it.
- Tilt polaroids and stickers a little, and lean neighbours in opposite directions.
- Use brick red only for routes, starts and "not yet" states.
- Give each screen exactly one highlighter swipe and one handwritten line.

**Don't**
- Don't use black, pure grey or a second brand hue; depth comes from the two blues.
- Don't draw solid route lines or square-capped dashes; routes are always round dots.
- Don't put borders on cards or use system grouped lists and large nav bars.
- Don't use real photography or network images; scenes are drawn.
