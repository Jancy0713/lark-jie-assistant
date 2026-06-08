module.exports = [
  {
    name: '[Poop] 正常排便',
    category: 'parsing',
    input: '早上10点拉了一次大便，成型发黄',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'poop.count': 1,
        'poop.events.0.time': '10:00',
        'poop.events.0.texture': '成型',
        'poop.events.0.color': '黄',
      }
    }
  },
  {
    name: '[Rash] 皮肤起疹异常',
    category: 'parsing',
    input: '中午发现他屁股上起了两颗小红疹，有点明显的红',
    expect: {
      intent: 'record',
      parseStatus: 'completed',
      parsed: {
        'rash.events.0.location': '屁股',
      }
    }
  }
];
