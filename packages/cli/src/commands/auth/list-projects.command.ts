import {
  createClient,
  getOAuthProjects,
  isOAuthJwt,
  OAuthProject,
  resolveApiTokenWithOAuth,
} from "@alwaysmeticulous/client";
import { CommandModule } from "yargs";
import { wrapHandler } from "../../command-utils/sentry.utils";
import { CliUserError } from "../../utils/cli-user-error";
import { handleAuthFailure } from "../../utils/handle-auth-failure";

interface Options {
  json?: boolean;
}

export const listProjectsCommand: CommandModule<unknown, Options> = {
  command: "list-projects",
  describe:
    "List all Meticulous projects accessible to the authenticated user",
  builder: {
    json: {
      boolean: true,
      description:
        "Output projects as a JSON array of {id, name, organization: {name}} " +
        "instead of one 'organization/project' slug per line.",
      default: false,
    },
  },
  handler: wrapHandler(async ({ json }: Options) => {
    const apiToken = await resolveApiTokenWithOAuth({
      apiToken: null,
      enableOAuthLogin: true,
    });

    // Project-scoped API tokens (env var or legacy config) are bound to a
    // single project and cannot enumerate the user's full project list.
    if (!isOAuthJwt(apiToken)) {
      throw new CliUserError(
        "An API token (env var or legacy config) is already in use; it " +
          "is bound to a single project, so `auth list-projects` cannot " +
          "enumerate accessible projects.\n" +
          "To list projects, first run `meticulous auth logout` and unset " +
          "`METICULOUS_API_TOKEN`, then re-run this command to log in with " +
          "OAuth.",
      );
    }

    const client = createClient({ apiToken });

    let projects: OAuthProject[];
    try {
      projects = await getOAuthProjects(client);
    } catch (error) {
      handleAuthFailure(error);
      throw error;
    }

    if (json) {
      const payload = projects.map((p) => ({
        id: p.id,
        name: p.name,
        organization: { name: p.organization.name },
      }));
      process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
      return;
    }

    for (const p of projects) {
      process.stdout.write(`${p.organization.name}/${p.name}\n`);
    }
  }),
};
