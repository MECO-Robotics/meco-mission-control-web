export default async function* enforceWorkflowTestBudget(events) {
  for await (const event of events) {
    if (event.type === "test:summary" && !event.data.file && event.data.counts.tests > 3) {
      process.exitCode = 1;
      yield `Workflow test budget exceeded: ${event.data.counts.tests} of 3. Replace a lower-priority case.\n`;
    }
  }
}
