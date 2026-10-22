import { externalComparison } from "./finance-external-agent";
externalComparison()
  .then((report) => {
    console.log(JSON.stringify(report, null, 2));
    if (
      report.cases[0].verdict !== "pass" ||
      report.cases[1].verdict !== "fail"
    )
      process.exitCode = 1;
  })
  .catch(() => {
    console.error("Local external-agent example could not complete.");
    process.exitCode = 1;
  });
