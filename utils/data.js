const EXERCISE_LIBRARY = {
  "杠铃深蹲": {
    muscles: ["股四头肌", "臀大肌"],
    steps: ["双脚与肩同宽", "吸气下蹲至水平", "呼气脚跟蹬地发力"],
    tips: ["背部保持挺直", "膝盖不要内扣"],
    type: "strength"
  },
  "俯卧撑": {
    muscles: ["胸大肌", "肱三头肌", "核心"],
    steps: ["双手略宽于肩撑地", "身体保持一条直线", "下放至胸部接近地面后推起"],
    tips: ["避免塌腰或翘臀", "动作缓慢可控"],
    type: "strength"
  },
  "平板支撑": {
    muscles: ["腹直肌", "腹横肌", "臀肌"],
    steps: ["前臂撑地，肘在肩下方", "收紧核心，夹紧臀部", "保持匀速呼吸直到结束"],
    tips: ["腰部不要塌陷", "时间以动作质量为准"],
    type: "rehab"
  },
  "自由泳训练": {
    muscles: ["背阔肌", "核心肌群"],
    steps: ["保持身体水平", "交替划水与换气", "手肘高位入水"],
    tips: ["保持头部稳定", "避免耸肩"],
    type: "swim"
  },
  "蛙泳": {
    muscles: ["臀腿", "背部", "核心"],
    steps: ["抱水时手肘靠近身体", "蹬夹腿发力推进", "配合节奏换气与滑行"],
    tips: ["避免抬头过高", "滑行阶段保持身体伸展"],
    type: "swim"
  },
  "腰椎稳定训练": {
    muscles: ["竖脊肌", "腹横肌"],
    steps: ["俯卧位双手放在额前", "轻轻抬起上半身", "保持3秒回到原位"],
    tips: ["出现疼痛立即停止", "保持呼吸不憋气"],
    type: "rehab"
  },
  "坐姿划船": {
    muscles: ["背阔肌", "菱形肌", "肱二头肌"],
    steps: ["挺胸收肩，核心收紧", "向后拉至肘部贴近身体", "控制回到原位"],
    tips: ["不要耸肩或借力后仰", "用背部发力不是手臂"],
    type: "strength"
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
    { name: "腰椎稳定训练", detail: "10分钟" },
    { name: "猫牛式拉伸", detail: "3组x12次" },
    { name: "颈部放松拉伸", detail: "6分钟" },
    { name: "平板支撑", detail: "3组x45秒" }
  ]
};

const REHAB_COURSES = [
  {
    id: 101,
    category: "腰椎",
    title: "腰椎热身与缓解疼痛动作",
    duration: "12min",
    source: "Bilibili",
    views: "12.8k",
    // Native play via <video>. Replace with your own CDN / VOD mp4 for production.
    videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    // Optional fallback (web). Not used when videoUrl exists.
    webUrl: "https://m.bilibili.com/video/BV1Wb411C75r"
  },
  {
    id: 102,
    category: "腰椎",
    title: "核心稳定性进阶",
    duration: "8min",
    source: "Bilibili",
    views: "8.5k",
    videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    webUrl: "https://m.bilibili.com/video/BV1dh4uzTEsj"
  },
  {
    id: 103,
    category: "颈椎",
    title: "5分钟颈椎减压",
    duration: "5min",
    source: "Bilibili",
    views: "24.1k",
    videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    webUrl: "https://m.bilibili.com/video/BV1uR4y1b74Y"
  },
  {
    id: 104,
    category: "全身",
    title: "睡前全身放松拉伸",
    duration: "15min",
    source: "Bilibili",
    views: "3.2w",
    videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    webUrl: "https://m.bilibili.com/video/BV14y411z71y"
  },
  {
    id: 105,
    category: "肩颈",
    title: "肩颈与上背部解压拉伸",
    duration: "30min",
    source: "Bilibili",
    views: "25.2w",
    videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    webUrl: "https://m.bilibili.com/video/BV1kV411j7VJ"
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
