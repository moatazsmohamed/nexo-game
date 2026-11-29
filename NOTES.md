# NEXO – نِكسو: ملاحظات العمل

- الديمو الأصلي: https://cyberheroes-five.vercel.app/ (أبطال السايبر؛ جزيرة واحدة للتصيّد، Three.js، العامية المصرية، البومة رفيق، الشرير هاكو)
- المشروع: /home/ubuntu/cloudguards (Three.js + Rapier + Vite). الاسم الداخلي cloudguards، والعنوان NEXO – نِكسو
- Blueprint id: gbp_fc1c4f0668adcc466bc437b2، revision 2، الحالة approved
- شات التصميم المنفصل: https://manus.im/app/U3GWuoKxbF64XjT4xQK7sK (فيه اللوجو والشخصيات والهوية)
- اختار المستخدم 3 عوالم يختار بينها الطفل: story وneon وpaper (المصدر src/game/themes.ts، والصور المصغّرة public/ui/theme-*.webp)
- الخطوط: Baloo Bhaijaan 2 وNoto Kufi Arabic، والملفات في public/fonts
- أصول المشاركة: assets/share/og.png وassets/share/favicon.png، والمسودات في art/ (مستبعدة من git)
- المتبقي: تحديث index.html (preload الخطوط)، تحديث scripts/smoke.mjs، تشغيل dev وفحص smoke، تجهيز sharing (game-sharing.json + POST game/sharing/prepare)، ثم save-threejs.mjs ودفع checkpoint

- ٢٩ نوفمبر ٢٠٢٦: البناء بقى مستقل عن مانوس. صور المشاركة (`assets/share/og.png` و`favicon.png`) بقت في المستودع بنفس بصمة SHA-256 اللي كانت في `assets.lock.json`، وسكربتات مانوس (استرجاع الأصول، بناء المشاركة، جسر التيونينج) اتشالت، و`pnpm build` بقى `tsc + vite build + فحص الحجم + وسوم المشاركة`.
