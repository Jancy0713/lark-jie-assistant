# 友来特用药管理每日入口提示词

## 每天直接发给助手

```text
健康记录: 我来做今天的健康记录。

今天日期：
尿液 pH：
测 pH 的时间和场景：
友来特实际吃法：
饮水大概：
排尿/尿色/不适感：
腰腹部或膀胱刺激感：
体温或感染相关感觉：
今天做得比较好的地方：
我有点担心或想问的地方：

请帮我保存成健康记录，保留原文，并提取：
1. 今日摘要
2. pH 记录
3. 用药记录
4. 饮水和症状
5. 需要后续观察或问医生的问题

只做记录、整理和提醒，不替代医生判断。
```

## 更自然的短版

```text
健康记录: 今天 pH 是 6.5，下午 3 点空腹测的。早上友来特 1 平勺，中午跳过，晚上准备 2 平勺。今天喝水大概 2300ml，尿色还可以，左腰没有明显痛，就是膀胱有一点点刺激感。我担心 pH 波动太大，帮我记录并整理一下。
```

## 数据结构目标

每日记录不需要用户手动填完整表格，助手内部按这个结构保存：

```json
{
  "date_key": "YYYY-MM-DD",
  "type": "daily_checkin",
  "raw_text": "用户原文",
  "summary": "今日简短摘要",
  "payload": {
    "ph": [
      {
        "time": "15:00",
        "value": 6.5,
        "context": "空腹，下一次吃药前"
      }
    ],
    "medication": [
      {
        "name": "友来特",
        "time": "早",
        "dose": "1 平勺",
        "actual_taken": true
      }
    ],
    "water_ml_estimate": 2300,
    "symptoms": [],
    "urination": {
      "color": "",
      "frequency_note": "",
      "discomfort_note": ""
    },
    "questions_for_doctor": [],
    "follow_up_observations": []
  }
}
```
