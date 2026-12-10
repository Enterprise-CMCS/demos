import { buildContextUserFromClaims } from "./auth";
import type { AuthorizationClaims, ContextUser } from "./auth";
import { createLoaders } from "./loaders";
import type { Loaders } from "./loaders";
import { getAmendmentDataSource } from "./model/amendment/amendmentData";
import type { AmendmentDataSource } from "./model/amendment/amendmentData";

export interface DataSources {
  amendment: AmendmentDataSource;
}

export interface GraphQLContext {
  user: ContextUser;
  loaders: Loaders;
  dataSources: DataSources;
}

export function createDataSources(user: ContextUser): DataSources {
  return {
    amendment: getAmendmentDataSource(user),
  };
}

export async function buildContext(claims: AuthorizationClaims): Promise<GraphQLContext> {
  const user = await buildContextUserFromClaims(claims);
  const dataSources = createDataSources(user);
  return { user, loaders: createLoaders(user, dataSources.amendment), dataSources };
}
