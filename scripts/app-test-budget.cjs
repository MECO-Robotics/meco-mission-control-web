module.exports = function enforceAppTestBudget(results) {
  if (results.numTotalTests > 24) {
    throw new Error(`Application test budget exceeded: ${results.numTotalTests} of 24. Replace a lower-priority case.`);
  }
  return results;
};
