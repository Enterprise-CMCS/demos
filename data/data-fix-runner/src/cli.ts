import { dataFix } from "./dataFix";
import { dataFixLint } from "./dataFixLint";

export async function main(args: string[] = process.argv.slice(2)): Promise<number> {
  const command = args[0];
  if (!command) {
    console.error("usage: demosdfx <lint [dir] | run <env> <file> [--apply]>");
    return 1;
  }

  switch (command) {
    case "lint": {
      const dir = args.at(1);
      if (args.length > 2 || dir?.startsWith("--")) {
        console.error("usage: demosdfx lint [dir]");
        return 1;
      }
      return await dataFixLint(dir);
    }
    case "run": {
      const environment = args.at(1);
      const file = args.at(2);
      const flag = args.at(3);
      if (
        !environment ||
        environment.startsWith("--") ||
        !file ||
        file.startsWith("--") ||
        args.length > 4 ||
        (flag !== undefined && flag !== "--apply")
      ) {
        console.error("usage: demosdfx run <env> <file> [--apply]");
        return 1;
      }
      return await dataFix(environment, file, {
        apply: flag === "--apply",
        approvedBy: process.env.APPROVED_BY,
        appliedBy: process.env.APPLIED_BY,
        gitCommit: process.env.GIT_COMMIT,
        buildUrl: process.env.BUILD_URL,
        ...(process.env.DATA_FIX_RESULT_FILE ? { ciResultFile: process.env.DATA_FIX_RESULT_FILE } : {}),
      });
    }
    default:
      console.error(`Unknown command: ${command}`);
      return 1;
  }
}
