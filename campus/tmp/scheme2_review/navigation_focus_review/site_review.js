// Display the reviewed sources without changing the archived model or field IDs.
const SiteReview = (() => {
  'use strict';
  const garage = {
    '-2F': {
      label: '-2F（手绘）', sketch: true, source: '2026 年 10 月手绘',
      note: '作图人确认画的是地下二层，“下”标记从地下一层进入本层的坡道。草图凭记忆绘制，比例未标定，楼梯和电梯通往哪些楼层仍待核实。'
    },
    '-2F(2010方案)': {
      label: '-2F（2010 方案）', source: '2010 年方案三',
      note: '这是地下二层的规划图。另存的手绘图也已确认为地下二层，两图的斜墙、坡道与楼梯位置有差异。'
    },
    '-1F': {
      label: '-1F（2010 方案）', source: '2010 年方案三',
      note: '这是地下一层的规划图。图中的斜墙与手绘地下二层相似，不能据此把手绘图改标为地下一层。'
    }
  };
  function floorInfo(buildingId, floorKey) {
    return buildingId === 'legacy-07' && Object.hasOwn(garage, floorKey) ? garage[floorKey] : null;
  }

  // Each frame is a crop [x, y, width, height] within a single drawing.
  function point(buildingId, floorKey, spaceId, title, frame, openingId) {
    const dataset = buildingId.startsWith('legacy-') ? 'legacy' : 'scheme2';
    return { target: { dataset, buildingId, floorKey: String(floorKey), spaceId }, title, frame, openingId };
  }
  const campus = (id, title, frame) => point('legacy-campus', '总图', id, title, frame);
  const plan = (id, title, frame) => point('scheme2-campus', 'campus', id, title, frame);
  const topics = [
    {
      id: 'plaza', title: '中央广场与文萃楼', pairs: [
        {
          label: '广场边界', category: 'boundary',
          finding: '总图已把文萃楼主楼和厅体合为一个选区，保留了广场东部。方案二画在广场上的椭圆厅仅作历史对照。',
          question: '广场东侧的铺装到哪里结束？请在图上标出厅体外墙和入口台阶的位置。',
          views: [campus('cam-015', '中央广场', [735,385,490,390]),
                  plan('s2-hall', '规划椭圆厅', [1760,973,770,545])]
        },
        {
          label: '厅体与首层', category: 'opening',
          finding: '总图把南侧厅体计入文萃楼。原站首层图在南侧画有入口门斗，两张图的坐标和比例各自独立。',
          question: '首层南入口是否朝向广场？请标出从广场可见的门、台阶和外墙转角。',
          views: [campus('cam-001', '文萃楼主楼和厅体', [735,385,490,390]),
                  point('legacy-07', '1F', 'zhl-1F-021', '文萃楼首层南入口', [330,390,490,338])]
        }
      ]
    },
    {
      id: 'north', title: '北侧条楼与斜翼', pairs: [
        {
          label: '北侧条楼', category: 'connection',
          finding: '总图按反馈去掉了最北侧分离的折弯轮廓。方案二的④标在斜翼圆端，横向条楼没有独立楼号。',
          question: '北侧条楼使用什么楼名？条楼与斜翼在哪里相接，哪些楼层有相通的门或连廊？',
          views: [campus('cam-022', '保留的条楼与斜翼', [1030,20,356,270]),
                  plan('s2-b4a', '北侧条形屋顶', [2254,320,406,328])]
        },
        {
          label: '文景楼椭圆厅', category: 'connection',
          finding: '文景楼的椭圆厅已经确认。历史总图把④标在斜翼圆端，现有资料还不能证明整个条楼都属于文景楼。',
          question: '从椭圆厅去斜翼经过哪个门厅？请标明看到的楼层、门的位置和楼名牌。',
          views: [campus('cam-003', '文景楼椭圆厅', [1060,50,310,234]),
                  plan('s2-b4b', '④号楼斜翼圆端', [2254,320,406,328])]
        }
      ]
    },
    {
      id: 'buildings', title: '文瑞楼与文心楼', pairs: [
        {
          label: '⑥ 文瑞楼', category: 'boundary',
          finding: '⑥是文瑞楼。方案二第 2 页旧称“国内部教学辅助楼”。原站收录了文瑞楼一至三层。',
          question: '文瑞楼北侧的走廊是否计入楼体轮廓？请标明所依据的楼层和资料年份。',
          evidence: ['positions.html#old-teaching', '核对⑥的旧图编号和图题'],
          views: [campus('cam-009', '⑥ 文瑞楼', [321,706,367,255]),
                  plan('s2-b6', '⑥ 文瑞楼', [1082,1376,587,402])]
        },
        {
          label: '⑦ 文心楼', category: 'boundary',
          finding: '⑦是文心楼。方案二旧称“行政办公楼”，第 58 至 60 页画的是七层规划。原站另有文心楼一至四层资料。',
          question: '文心楼东北角与南入口的轮廓与哪张图相符？请用标注或照片说明具体位置。',
          evidence: ['positions.html#administration', '核对⑦的旧图编号和图题'],
          views: [campus('cam-019', '⑦ 文心楼', [554,522,323,258]),
                  plan('s2-b7', '⑦ 文心楼', [1494,1200,395,300])]
        },
        {
          label: '原老教学楼图纸', category: 'other',
          finding: '方案二第 39 至 42 页题为“原老教学楼”。图中层数和长条形轮廓与⑥相符，两张首层图仅供比较。',
          question: '是否有资料能把这几页图纸与⑥直接对应起来？请注明图纸年份、楼号和页码。',
          evidence: ['positions.html#old-teaching', '查看编号表和图题'],
          views: [point('legacy-06', '1F', 'wrl-1F-016', '文瑞楼首层门厅', [273,225,596,384]),
                  point('old_teaching', 1, 'old-p39-hall', '原老教学楼首层大厅', [390,405,2500,1330])]
        },
        {
          label: '二层连廊', category: 'connection',
          finding: '第 55 页文杰楼南口写有“与老教学楼连廊”，第 40 页北口写有“与文杰楼连廊”。两处图注互相点名，未标明⑥号楼，也不能确认连廊已建成。',
          question: '是否有标明连廊两端楼名、楼层和高差的图纸或现场标牌？请分别注明两端的位置。',
          views: [point('wenjie', 2, 's2-p55-s017', '文杰楼二层南口', [1522,1362,405,292], 's2-p55-o023'),
                  point('old_teaching', 2, 'old-p40-hall', '原老教学楼二层北口', [1410,601,425,307], 'old-p40-north-bridge')]
        }
      ]
    },
    {
      id: 'garage', title: '车库入口与地下边界', pairs: [
        {
          label: '地下二层', category: 'boundary',
          finding: '两份资料都画地下二层。作图人确认手绘的“下”指从地下一层进入地下二层的坡道。手绘有东南斜墙和东侧长走道，规划图的布局不同。',
          question: '请标出坡道落点、东南斜墙和东侧走道的尽头。手绘图没有可靠比例，请另附尺寸依据。',
          views: [point('legacy-07', '-2F', 'zhl-B2SK-010', '手绘下行坡道', [0,250,1280,2150]),
                  point('legacy-07', '-2F(2010方案)', 'zhl--2F-020', '规划车道坡道段', [204,150,820,594])]
        },
        {
          label: '地面出入口', category: 'opening',
          finding: '总图在南门附近标的是地下自行车库出入口。地下一层规划图另有西南汽车坡道，两处标记没有已核实的地面对接关系。',
          question: '汽车和自行车出入口各在什么位置？请按现场标牌分别记录，并注明附近的楼或道路。',
          views: [campus('cam-053', '自行车库出入口', [766,676,281,201]),
                  point('legacy-07', '-1F', 'zhl--1F-025', '地下一层西南汽车坡道', [311,552,395,288])]
        },
        {
          label: '方案二坡道', category: 'opening',
          finding: '方案二的剖面将停车场画在文萃楼下方。第 16 页标有两处汽车坡道，地下范围与总图还未精确对齐。',
          question: '有标明坡道朝向和地面出口的竣工平面图吗？请分别核对两处位置，保留图纸年份。',
          evidence: ['positions.html#garage', '查看剖面和车库图例'],
          views: [point('garage', 0, 'garage-p16-ramp-east', '东侧汽车坡道', [1720,620,795,577]),
                  point('garage', 0, 'garage-p16-ramp-southwest', '西南汽车坡道', [625,1457,795,577])]
        }
      ]
    },
    {
      id: 'roofs', title: '独立构件与屋顶', pairs: [
        {
          label: '北翼归属', category: 'name',
          finding: '方案二在①号文萃楼北侧另画了一块屋顶。两块轮廓之间留有空隙，图纸没有给北翼独立编号。',
          question: '是否有标明北翼名称、归属或与主楼连接方式的图纸？请标出两者之间的分界。',
          views: [plan('s2-c1n', '独立北翼屋顶', [1730,803,766,459]),
                  plan('s2-c1', '① 文萃楼主楼', [1730,803,766,459])]
        },
        {
          label: '文萃楼西梯', category: 'connection',
          finding: '第 30 页七层西梯和第 33 页屋顶梯间的位置与梯段方向可供对照。屋顶是专项视图，通行情况未确认。',
          question: '现有楼层导览或竣工图如何标注七层西梯的终点？只需核对图纸或公开标牌。',
          views: [point('wencui', 7, 's2-p30-s001', '七层西梯', [855,934,492,353]),
                  point('wencui', 8, 'wencui-p33-roof-stair', '屋顶西侧梯间', [860,927,492,353])]
        },
        {
          label: '国际宿舍东梯', category: 'connection',
          finding: '第 23 页上半部是宿舍五层，下半部是屋顶平面。两处东梯可在图纸上对照，未建立与教学翼的连接。',
          question: '楼层标识或竣工图是否写明宿舍东梯的服务楼层？请按资料原文记录。',
          views: [point('international_dorm', 5, 's2-p23-s002', '宿舍五层东梯', [1890,570,477,347]),
                  point('international_dorm', 6, 'international_dorm-p23-roof-stair', '宿舍屋顶东梯', [1890,1310,477,347])]
        }
      ]
    }
  ];
  function find(target) {
    for (const topic of topics) for (const pair of topic.pairs) {
      const view = pair.views.find(({target: t}) => t.dataset === target.dataset &&
        t.buildingId === target.buildingId && t.floorKey === target.floorKey && t.spaceId === target.spaceId);
      if (view) return {topic, pair, view};
    }
    return null;
  }
  return { topics, find, floorInfo };
})();
if (typeof module === 'object' && module.exports) module.exports = SiteReview;
