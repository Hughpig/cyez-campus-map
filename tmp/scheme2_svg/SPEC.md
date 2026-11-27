# 方案二图纸转录规范（subagent 必读）

> 目标：把 `docs/曹杨第二中学改扩建工程建筑设计方案二.pdf` 的某一页，转成**可合并进本项目模型**的 JSON。
> 分工：你只做**分配给你的那几页**，产出写到指定目录，**不要动** `model/`、`viewer.html`、其他人的目录。
> 进度台账：`tmp/方案二转录_进度.md`（你完成后在 §0 表里改你自己那几行）。

---

## 1. 工具（已写好、已验证）

```bash
# 渲染 + 自动抠房间 + 出核验叠加图（务必先跑这个看清底图）
python tmp/inventory/tools/extract_page.py --page 54 --dpi 600
#   -> tmp/scheme2_svg/p54/page.png        该页 600dpi 渲染（6618×4678）
#   -> tmp/scheme2_svg/p54/rooms_auto.json 自动房间多边形（未命名）
#   -> tmp/scheme2_svg/p54/overlay.png     红框 + 编号叠加图（核验用）
#   -> tmp/scheme2_svg/p54/blue_mask.png / line_mask.png
```

- 600dpi 下房间填色块**干净可分离**，`rooms_auto.json` 已能对上 80~90% 的房间，你的工作是**修形状 + 给名字 + 建门洞**。
- 只看某一块图时加 `--bbox x1,y1,x2,y2`（600dpi 像素坐标）。注意此时 `rooms_auto.json` 坐标已经是**整页坐标**（脚本自动偏移）。
- 看细节：用 Python 裁 `page.png` 再放大 2~3 倍保存成 png，然后用 Read 工具看图（不要用 cv2.imshow）。

## 2. 坐标约定

- **一律用 600dpi 整页像素坐标**（x 右、y 下，原点在页面左上）。不同页的 600dpi 尺寸相同：6618×4678。
- 页内比例：每页右下角有比例尺 `0 2.5 5 10 20m`，另有用尺寸链（4500/6000/7500）可反推。
  把"1 米 = 多少像素"写进该页 JSON 的 `mPerPx`（600dpi 像素），并在 `mPerPxBasis` 写明依据。
- **不要**自己换算成方案三的 1164×873 坐标，合并时由合并脚本算。

## 3. 每页产出

```
tmp/scheme2_svg/pNN/
  pNN.json      ← 主产物（格式见 §4）
  page.png      ← 工具生成，保留
  overlay.png   ← 工具生成，保留
  check_*.png   ← 你自己出的局部核验图，保留（别人要复查）
```

## 4. JSON 格式

```jsonc
{
  "page": 54,
  "sheetTitle": "国内教学部教学楼（原文文杰楼）",   // 图名条上的原文
  "floorLabel": "一层平面图",                      // 图下方的层名
  "levels": [1],                                   // 对应真实楼层；标准层写 [2,3,4,5]
  "mPerPx": 0.00183,                               // 米/像素（600dpi）
  "mPerPxBasis": "尺寸链 4500×13=58500 对应 x 1520→5080 px",
  "pxScale": 600,
  "outline": { "polygon": [[x,y],...], "note": "" },   // 外墙外皮轮廓
  "grid": {
    "vertical":   [{"label":"①","x":1520}],          // 轴号（图纸上下两排圆圈）
    "horizontal": [{"label":"Ⓐ","y":1600}]
  },
  "rooms": [
    {
      "id": "wjl-1F-001",            // <楼栋缩写>-<层>-<序号>
      "name": "教室(1)",              // 图上写的字；读不清就写 "未识别房间"
      "type": "classroom",            // 词表见 model/schema.md §RoomData
      "polygon": [[x,y],...],
      "confidence": "high",
      "note": ""
    }
  ],
  "openings": [
    {"between": ["wjl-1F-001","wjl-1F-007"], "kind":"door", "at":[x,y], "confidence":"high"}
  ],
  "vertical": [
    {"kind":"stairs","name":"楼梯1","roomId":"wjl-1F-002","connects":["1F","2F"],"note":""}
  ],
  "notes": ["图上"曹阳"为"曹杨"错别字"]
}
```

### 铁律（踩过的坑，务必遵守）

1. **直角走折线，不要斜边**。外墙转角 90°，多边形必须 `(a,y1)→(a,y2)→(b,y2)`，不能一步斜切。弧形墙（文杰楼两端半圆、行政楼西南弧）用 8~16 点折线近似。
2. **多边形不能自交**。两条边界线之间的条带，两条线必须**同向**遍历。
3. **名字照抄图上文字**，读不清写 `未识别房间` + `confidence: low` + `note` 写你看到的笔画线索。**严禁**凭"这应该是教室"编名字。
4. **门洞**记"房间之间连通"，位置取门弧中点。对外门用 `between: [房间id, "outside"]`。
5. **楼梯/电梯**都要作为房间录入（`type: stairs` / `elevator`），并在 `vertical[]` 里登记连到哪层。
6. 房间多边形**贴合蓝色填充边缘**，误差容忍 3~6 px（600dpi）。宁可粗一点也不要凹进去。
7. 图上的**家具/桌椅/洁具**不要画。大空间整间一个多边形。
8. **不要**转录尺寸数字、标高符号、轴线圈本身（轴号进 `grid` 即可）。

## 5. 自检（完成前必做）

```bash
python tmp/inventory/tools/check_sheet.py --page 54
```
它会报：多边形自交 / 房间覆盖率（Σ房间面积 ÷ 外墙面积，期望 0.75~0.95）/ 未命名房间数 / 名字与 `rooms_auto.json` 的匹配率。
**覆盖率 <0.7 说明漏房间，>0.98 说明有重叠**，都要回去改。

## 6. 已完成的部分（别重做）

- 62 页 200dpi 渲染 + 全页 OCR：`tmp/inventory/ocr/pgNN.{tsv,txt}`。OCR 对**房间名漏识严重**（字太小），
  但**尺寸数字和标题**可用。查某页有什么字：`grep -v '^[0-9]*,[0-9]*\s*[0-9]*$' tmp/inventory/ocr/pg54.txt`
- 页面清单见 `tmp/方案二转录_进度.md` §2。
