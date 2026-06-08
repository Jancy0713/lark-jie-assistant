const feeding = require('./e2e-cases/01_feeding');
const sleep = require('./e2e-cases/02_sleep');
const poop_rash = require('./e2e-cases/03_poop_rash');
const vitals_care = require('./e2e-cases/04_vitals_care');
const combined = require('./e2e-cases/05_combined');
const system = require('./e2e-cases/06_system');
const toddler = require('./e2e-cases/07_toddler');
const reports = require('./e2e-cases/08_reports');

// 将所有细分模块拼接为一个测试数组供给 test-baby-e2e 运行器
const TEST_CASES = [
  ...feeding,
  ...sleep,
  ...poop_rash,
  ...vitals_care,
  ...combined,
  ...system,
  ...toddler,
  ...reports
];

module.exports = {
  TEST_CASES
};
