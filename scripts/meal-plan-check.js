const fs = require('node:fs');
const path = require('node:path');
const { readSnapshot, readDishMemory } = require('../lib/meal-plan/data');
const { checkMealPlan } = require('../lib/meal-plan/rule-check');

const USAGE = 'Usage: node scripts/meal-plan-check.js --file path/to/plan.json --date YYYY-MM-DD';

function parseArgs(argv) {
  const args = { file: '', targetDate: '' };
  for (let index = 2; index < argv.length; index += 1) {
    if (argv[index] === '--file') {
      args.file = argv[index + 1] || '';
      index += 1;
      continue;
    }
    if (argv[index] === '--date') {
      args.targetDate = argv[index + 1] || '';
      index += 1;
    }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.file) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  const planPath = path.resolve(args.file);
  const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
  const snapshot = readSnapshot();
  const dishMemory = readDishMemory();
  const targetDate = args.targetDate || plan.date_key || snapshot.as_of_date;
  const result = checkMealPlan({ targetDate, snapshot, dishMemory, plan });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) {
    process.exitCode = 1;
  }
}

main();
