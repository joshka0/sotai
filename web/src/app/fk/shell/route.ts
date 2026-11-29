import type { AppRoute } from '../root/routes';

export function shellSpace(route: AppRoute): string | null {
  switch (route._tag) {
    case 'SpaceHome': case 'Page': case 'NativeBoard': case 'Folder': case 'Graph': case 'SpaceSettings': case 'Tours':
      return route.space;
    default:
      return null;
  }
}
