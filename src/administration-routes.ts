import { inject } from '@angular/core';
import { type RedirectFunction, Router } from '@angular/router';
import { workspaceModelsRoute } from './workspace-models-api';

export const administrationRoute = '/administration';
export const usersRoute = '/administration/users';
export const rolesRoute = '/administration/roles';
export const companiesRoute = '/administration/companies';
export const systemRoute = '/administration/system';

// Earlier page tabs were fragments of /administration; each now has its own
// entry in the module navigation. Sections of System keep their fragment.
const FORMER_TABS: Readonly<Record<string, readonly [string, string?]>> = {
  users: [usersRoute],
  organizations: [companiesRoute],
  models: [workspaceModelsRoute],
  overview: [systemRoute],
  services: [systemRoute, 'services'],
  mongodb: [systemRoute, 'database'],
  messaging: [systemRoute, 'messaging'],
  'relay-heartbeat': [systemRoute, 'relay-heartbeat'],
  interfaces: [systemRoute],
  logs: [systemRoute, 'logs'],
  maintenance: [systemRoute, 'services'],
  'application-health': [systemRoute, 'logs'],
};

export const administrationRedirect: RedirectFunction = ({ fragment }) => {
  const [route, section] = (fragment && FORMER_TABS[fragment]) || [systemRoute];
  return inject(Router).createUrlTree([route], {
    ...(section ? { fragment: section } : {}),
  });
};
