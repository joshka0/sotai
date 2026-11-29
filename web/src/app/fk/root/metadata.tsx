import { createContext, useContext, useEffect } from 'react';
import { productName } from '../../../theme';
import { BridgeEvent, type IslandBridge } from './bridge';

export interface MetadataPublisher { bridge: IslandBridge; lifetime: number }

export const MetadataContext = createContext<MetadataPublisher | null>(null);

export function useRouteTitle(title: string): void {
  const publisher = useContext(MetadataContext);
  const bridge = publisher?.bridge;
  const lifetime = publisher?.lifetime;
  useEffect(() => {
    if (bridge && lifetime !== undefined) bridge.send(BridgeEvent.TitleChanged({ routeLifetime: lifetime, title }));
  }, [bridge, lifetime, title]);
  useEffect(() => () => {
    if (bridge && lifetime !== undefined) bridge.send(BridgeEvent.TitleChanged({ routeLifetime: lifetime, title: productName() }));
  }, [bridge, lifetime]);
}

export function useRouteLanguage(language: string | null): void {
  const publisher = useContext(MetadataContext);
  const bridge = publisher?.bridge;
  const lifetime = publisher?.lifetime;
  useEffect(() => {
    if (!bridge || lifetime === undefined) return;
    bridge.send(BridgeEvent.SiteLanguageChanged({ routeLifetime: lifetime, language }));

    return () => { bridge.send(BridgeEvent.SiteLanguageChanged({ routeLifetime: lifetime, language: null })); };
  }, [bridge, lifetime, language]);
}
