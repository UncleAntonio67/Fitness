// Keep this file UTF-8. It is used as the single source of truth for exercise names.
// Data is intentionally small and curated for a "daily use" mini program.

const EXERCISE_LIBRARY = {
  "杠铃深蹲": {
    muscles: ["股四头肌", "臀大肌", "核心"],
    steps: ["双脚与肩同宽站立", "吸气下蹲至大腿接近平行", "呼气站起，脚跟发力"],
    tips: ["背部保持挺直", "膝盖方向跟随脚尖"],
    type: "strength"
  },
  "俯卧撑": {
    muscles: ["胸大肌", "肱三头肌", "核心"],
    steps: ["双手略宽于肩撑地", "身体保持一条直线", "下放至胸部接近地面后推起"],
    tips: ["避免塌腰或撅臀", "动作慢一点更可控"],
    type: "strength"
  },
  "坐姿划船": {
    muscles: ["背阔肌", "菱形肌", "肱二头肌"],
    steps: ["挺胸收肩，核心收紧", "向后拉至肘部贴近身体", "控制回到起始位置"],
    tips: ["不要耸肩", "用背发力而不是手臂甩"],
    type: "strength"
  },
  "平板支撑": {
    muscles: ["腹直肌", "腹横肌", "臀肌"],
    steps: ["前臂撑地，肘在肩下方", "收紧核心，夹紧臀部", "保持匀速呼吸到结束"],
    tips: ["腰部不要塌陷", "先保证质量再加时间"],
    type: "rehab"
  },
  "猫牛式拉伸": {
    muscles: ["脊柱", "核心"],
    steps: ["四点跪姿，双手撑地", "吸气塌腰抬头，呼气拱背低头", "缓慢循环 8-12 次"],
    tips: ["动作幅度以舒适为主", "保持节奏均匀"],
    type: "rehab"
  },
  "颈部放松拉伸": {
    muscles: ["斜方肌", "胸锁乳突肌"],
    steps: ["坐姿保持脊柱延展", "头部缓慢侧倾，手轻扶增加拉伸感", "左右各保持 20-30 秒"],
    tips: ["避免用力拉扯", "出现眩晕立即停止"],
    type: "rehab"
  },
  "自由泳训练": {
    muscles: ["背阔肌", "核心肌群"],
    steps: ["保持身体水平", "交替划水与换气", "手臂高位入水"],
    tips: ["头部保持稳定", "避免耸肩"],
    type: "swim"
  },
  "蛙泳": {
    muscles: ["大腿", "背部", "核心"],
    steps: ["抱水时手臂靠近身体", "夹紧腿发力推进", "配合节奏换气与滑行"],
    tips: ["避免抬头过高", "滑行阶段保持伸展"],
    type: "swim"
  }
};

const PRESET_DATA = {
  strength: [
    { name: "杠铃深蹲", detail: "3组x12次" },
    { name: "坐姿划船", detail: "4组x10次" },
    { name: "俯卧撑", detail: "3组x10次" }
  ],
  swim: [
    { name: "自由泳训练", detail: "500米" },
    { name: "蛙泳", detail: "1000米" }
  ],
  rehab: [
    { name: "平板支撑", detail: "3组x45秒" },
    { name: "猫牛式拉伸", detail: "3组x12次" },
    { name: "颈部放松拉伸", detail: "6分钟" }
  ]
};

const REHAB_COURSES = [
  {
    id: 101,
    category: "腰背",
    title: "腰背热身与缓解紧张",
    duration: "12min",
    level: "入门",
    source: "内置课程",
    steps: [
      { title: "猫牛式 8 次", desc: "缓慢呼吸，脊柱逐节活动" },
      { title: "髋屈肌拉伸 30 秒", desc: "左右各 1 组，避免塌腰" },
      { title: "臀桥 12 次", desc: "收紧臀部，顶峰停 1 秒" },
      { title: "死虫式 10 次", desc: "核心稳定，腰背贴地" },
      { title: "放松呼吸 1 分钟", desc: "鼻吸口呼，恢复心率" }
    ],
    tips: ["若出现刺痛请立即停止", "动作以“可控且不痛”为标准"]
  },
  {
    id: 102,
    category: "核心",
    title: "核心稳定基础课",
    duration: "8min",
    level: "入门",
    source: "内置课程",
    steps: [
      { title: "平板支撑 30 秒", desc: "保持肩胛稳定，腰不塌" },
      { title: "侧桥 20 秒", desc: "左右各 1 组，髋保持抬起" },
      { title: "鸟狗式 10 次", desc: "对侧伸展，避免身体晃动" },
      { title: "卷腹 12 次", desc: "小幅度，避免颈部代偿" }
    ],
    tips: ["宁可时间短，也要动作标准", "训练后做 1 分钟拉伸"]
  },
  {
    id: 103,
    category: "颈肩",
    title: "5 分钟颈肩放松",
    duration: "5min",
    level: "随时",
    source: "内置课程",
    steps: [
      { title: "下巴回收 10 次", desc: "颈椎后缩，避免仰头" },
      { title: "上斜方肌拉伸 30 秒", desc: "左右各 1 组" },
      { title: "胸小肌拉伸 30 秒", desc: "开胸，肩不耸" },
      { title: "肩胛绕环 10 次", desc: "肩胛上提后收再下沉" }
    ],
    tips: ["拉伸要有牵拉感但不疼", "每小时坐久建议做一轮"]
  }
];

function makeFakeYearData() {
  const weeks = [];
  for (let i = 0; i < 52; i++) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      week.push({
        intensity: Math.floor(Math.random() * 5),
        duration: Math.floor(Math.random() * 60) + 10
      });
    }
    weeks.push(week);
  }
  return weeks;
}

module.exports = {
  EXERCISE_LIBRARY,
  PRESET_DATA,
  REHAB_COURSES,
  makeFakeYearData
};
