const fs = require('node:fs');

const {
  RECOMMENDATION_CONTEXT_FILE,
  readSnapshot,
  readDishMemory,
  ensureMealPlanDataDir,
} = require('../lib/meal-plan/data');
const { buildRecommendationContext } = require('../lib/meal-plan/context');

function parseArgs(argv) {
  const args = { targetDate: '' };

  for (let index = 2; index < argv.length; index += 1) {
    if (argv[index] === '--date') {
      args.targetDate = argv[index + 1] || '';
      index += 1;
    }
  }

  return args;
}

function main() {
  const args = parseArgs(process.argv);
  const snapshot = readSnapshot();
  const dishMemory = readDishMemory();
  const targetDate = args.targetDate || snapshot.as_of_date;
  const context = buildRecommendationContext({ targetDate, snapshot, dishMemory });

  ensureMealPlanDataDir();
  fs.writeFileSync(RECOMMENDATION_CONTEXT_FILE, context, 'utf8');
  console.log(`WROTE ${RECOMMENDATION_CONTEXT_FILE}`);
}

main();
