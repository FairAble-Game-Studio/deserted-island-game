# เกมเกาะร้าง / Deserted Island Adventure

**ไทย:** ผจญภัยบนเกาะร้าง 3D เก็บของ สร้างที่พัก แพ และปีนหอคอย

**English:** A 3D deserted-island adventure: collect resources, build a camp, a raft and climb the tower.

🌐 เล่นออนไลน์ / Play online (GitHub Pages): https://fairable-game-studio.github.io/deserted-island-game/

## เล่นออฟไลน์ในเครื่อง / Offline Play

**ไทย**
1. ดาวน์โหลด repo นี้ (ปุ่ม **Code → Download ZIP** แล้วแตกไฟล์) หรือ `git clone https://github.com/FairAble-Game-Studio/deserted-island-game.git`
2. ดับเบิลคลิกไฟล์ `index.html` เพื่อเปิดในเบราว์เซอร์ (Chrome, Edge, Safari, Firefox) — เล่นได้ทันทีโดยไม่ต้องต่ออินเทอร์เน็ต ไม่ต้องติดตั้งอะไร
3. หรือเปิดผ่านเซิร์ฟเวอร์ในเครื่อง: `python3 -m http.server 8000` แล้วเข้า `http://localhost:8000/`
4. มือถือ: เปิดลิงก์ GitHub Pages ด้านบนหนึ่งครั้งขณะมีเน็ต แล้วเลือก **เพิ่มไปยังหน้าจอหลัก / Add to Home Screen** จากนั้นเปิดจากไอคอนบนหน้าจอหลักได้แม้ไม่มีเน็ต (Service Worker `sw.js` จะเก็บเกมไว้ในเครื่อง)

**English**
1. Download this repo (**Code → Download ZIP**, then unzip) or `git clone https://github.com/FairAble-Game-Studio/deserted-island-game.git`
2. Double-click `index.html` to open it in your browser — it runs immediately with no internet and nothing to install.
3. Or serve it locally: `python3 -m http.server 8000`, then open `http://localhost:8000/`
4. Mobile: open the GitHub Pages link above once while online, then choose **Add to Home Screen**. After that the icon launches the game even without internet (the `sw.js` Service Worker keeps the game cached).

`index.html` is a single standalone file: the 3D engine and all game code are bundled inside, with no CDN or external downloads.

## วิธีเล่น / How to play

- **ไทย:** ใช้ปุ่มบนจอหรือคีย์บอร์ดเพื่อเดิน สำรวจ และสร้าง
- **English:** Use on-screen buttons or the keyboard to walk, explore and build.

## ไฟล์ใน repo / Files

| File | รายละเอียด / Description |
|---|---|
| `index.html` | เกมแบบไฟล์เดียว เล่นออฟไลน์ได้ / standalone offline-playable game |
| `manifest.json` | Web App Manifest สำหรับ Add to Home Screen / PWA manifest |
| `sw.js` | Service Worker เก็บเกมไว้เล่นออฟไลน์ / offline cache Service Worker |
| `icon-192.png`, `icon-512.png` | ไอคอนแอป / app icons |
| `src/` | ซอร์สโค้ดของเกม / game source code |

---
FairAble Game Studio
