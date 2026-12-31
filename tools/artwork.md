# 站点插图

主图使用内置图像生成工具 image_gen 创作，静态站点引用 `assets/operations.webp`。以下为生成时使用的完整提示词。

```text
Use case: stylized-concept. Asset type: original background art, extremely wide 3:1 panoramic landscape for a premium extraction video game fan index, no typography. Create a cinematic AAA key art close-up of a single anonymous fictional adult retrieval operator in shadow, at 72 percent across the image. He is seen in three-quarter side profile from the chest up, looking to the LEFT, wearing a dark charcoal modern tactical helmet, dark wraparound protective goggles with a subtle amber reflection, black face covering, fabric scarf, over-ear communications headset and rugged technical backpack. No visible weapons, no hands. Richly textured realistic materials, industrial weathering, striking rim light. Behind his head a huge painterly abstract burnt-orange slanted rectangle, like a slash painted on concrete, on a desaturated misty industrial landscape with distant gantry cranes and towers disappearing into smoke, faint flying dust. Leftmost 48 percent must be almost solid near-black cool charcoal fading smoothly into darker atmospheric haze and minimal barely visible industrial silhouettes for negative space for future HTML text. No bright imagery on the left. Keep middle third vertically around his goggles as main focal area to allow a very wide horizontal crop. Right edge fades to dark. Graphic cinematic poster composition with a handful of subtle orange paint specks, deep blacks, restrained steel greys, one strong block of vivid vermilion orange behind the hero. Dramatic and beautifully detailed, grounded military sci-fi, dynamic yet quiet, high contrast. Fill the canvas edge-to-edge. Do not include any text, numbers, logos, flags, insignia, game characters, lettering, HUD, symbols, UI, or border.
```

图鉴缩略图采用《三角洲行动》公开物品图标的低分辨率 WebP 版本，仅用于标识游戏条目。各条目对应的原始图标链接可在详情中打开，图标权利归原权利人所有。缩略图表示游戏内的基础物品，具体方案外观以游戏导入预览为准。

## 听声辨位

训练盘中央的 `assets/hearing/listener.webp` 为使用内置 image_gen 工具生成的原创俯视头盔，使用透明背景并转为 WebP。背景等高线由 [hearing-dial.js](../hearing-dial.js) 根据合成的高度场绘制。

```text
Use case: stylized 3D asset for a game audio training instrument on an original website.
Create ONE isolated, high-quality premium industrial 3D render of a tactical listening helmet with integrated large ear protectors and a comms boom mic, exactly orthographic from DIRECTLY OVERHEAD looking straight down on the crown. The FRONT of the helmet points to the TOP edge of the image, perfectly vertical orientation, left and right ear defenders clearly visible one on each side, symmetrical circular silhouette, the microphone curves upwards around toward the 12 o'clock position. No people, no head, no face, no neck, no shoulders, no hands. Cool slate grey brushed metal top shell with graphite seams and black graphite tactical fabric trim. Two very legible bands of saturated safety orange on the outer earcups and a single narrow orange centerline running lengthwise on the helmet. Dramatic cool studio edge highlights, medium-light shell reflecting a soft overhead light, strong material contrast, chunky recognizable silhouette readable at 130px against a dark grey backdrop. Modern military rescue industrial design, original, no logos, no flag, no text, no numbers. Pure transparent background, clean cutout, no ground, no environment, no global cast shadows, no circular frame, no UI or graphic elements. Square crop, object centered and occupying 90 percent of the image, clear margin around all edges. Absolutely top-down, like viewing a listener from the ceiling.
```

## 智能改枪

武器预览沿用码库的原枪图片。[配件缩略图](../assets/builder.webp) 每格 96 × 96 像素，依据[云码库改枪模拟器](https://www.yunmaku.com/gunsmith)的物品资料整理，仅作游戏物品标识，权利归原权利人所有。[配件表](../data/builder.js) 的 `parts[id][3]` 对应 `icons` 的下标。将 `https://playerhub.df.qq.com/playerhub/60004/object/` 和对应数组项拼接可核对来源。

## 特勤处制造

[制造缩略图](../assets/crafting.webp) 由公开物品图标缩放后排列，每格 96 × 96 像素，仅作物品标识，权利归原权利人所有。[快照文件](../data/crafting.js) 中的 `items[id].icon` 指向 `icons` 数组下标。将 `https://playerhub.df.qq.com/playerhub/60004/object/` 与该数组项拼接即可核对原图。缺价产物和材料的物品编号及图标路径已在[云码库交易市场](https://www.yunmaku.com/market)逐项核对。
